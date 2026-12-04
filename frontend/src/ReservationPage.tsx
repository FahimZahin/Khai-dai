import { useEffect, useState } from "react";
import "./ReservationPage.css";

const API_BASE_URL =
  `${window.location.protocol}//${window.location.hostname}:8090`;

type ReservationResult = {
  id: number;
  tableNumber: number;
  customerName: string;
  partySize: number;
  reservationStart: string;
  reservationEnd: string;
  status: string;
};

function localDate(daysAhead: number) {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function ReservationPage() {
  const [receiptRef] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get("deposit")
      || sessionStorage.getItem("khaiReservationDeposit") || "");
  const [receipt, setReceipt] = useState<{reservationId: number; state: string} | null>(null);
  const [receiptError, setReceiptError] = useState("");

  useEffect(() => {
    if (!receiptRef) return;
    let active = true;
    let timer: number | undefined;
    async function refresh() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/reservation-deposits/${encodeURIComponent(receiptRef)}`,
          {cache: "no-store"});
        if (!response.ok) throw new Error("Could not retrieve the deposit receipt.");
        const result = await response.json();
        if (!active) return;
        setReceipt(result);
        setReceiptError("");
        if (result.state === "AWAITING") timer = window.setTimeout(refresh, 5000);
      } catch {
        if (active) {
          setReceiptError("Could not check payment. Refresh this page to try again.");
        }
      }
    }
    void refresh();
    return () => { active = false; window.clearTimeout(timer); };
  }, [receiptRef]);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [partySize, setPartySize] = useState("2");
  const [date, setDate] = useState(localDate(1));
  const [time, setTime] = useState("18:00");
  const [duration, setDuration] = useState("90");
  const [specialRequest, setSpecialRequest] = useState("");
  const [availableTables, setAvailableTables] = useState<number[]>([]);
  const [selectedTable, setSelectedTable] = useState("");
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<ReservationResult | null>(null);
  const [availabilityChecked, setAvailabilityChecked] = useState(false);

  const reservationStart = `${date}T${time}:00`;

  const getErrorMessage = async (response: Response) => {
    const body = await response.text();

    if (!body) return `Request failed (${response.status}).`;

    try {
      const parsed = JSON.parse(body);
      return parsed.message || parsed.detail || parsed.error ||
        `Request failed (${response.status}).`;
    } catch {
      return body;
    }
  };

  const checkAvailability = async () => {
    setError("");
    setSuccess(null);
    setAvailableTables([]);
    setSelectedTable("");
    setAvailabilityChecked(false);

    if (!date || !time) {
      setError("Please select a reservation date and time.");
      return;
    }

    const selectedDate = new Date(`${date}T${time}:00`);

    if (Number.isNaN(selectedDate.getTime()) ||
        selectedDate.getTime() <= Date.now()) {
      setError("Please select a future date and time.");
      return;
    }

    setLoadingAvailability(true);

    try {
      const params = new URLSearchParams({
        start: reservationStart,
        durationMinutes: duration,
        partySize
      });

      const response = await fetch(
        `${API_BASE_URL}/api/reservations/availability?${params}`,
        { headers: { Accept: "application/json" } }
      );

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const tables: number[] = await response.json();

      if (!Array.isArray(tables) ||
          tables.some((value) => !Number.isInteger(value))) {
        throw new Error("Unexpected availability response.");
      }

      setAvailableTables(tables);
      setAvailabilityChecked(true);

      if (tables.length === 0) {
        setError("No tables are available for this time. Please choose another time.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to check availability.");
    } finally {
      setLoadingAvailability(false);
    }
  };

  const submitReservation = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setSuccess(null);

    if (!availabilityChecked ||
        !selectedTable ||
        !availableTables.includes(Number(selectedTable))) {
      setError("Please check availability and select an available table.");
      return;
    }

    const selectedDate = new Date(`${date}T${time}:00`);

    if (selectedDate.getTime() <= Date.now()) {
      setError("The selected reservation time has passed. Check availability again.");
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim() || null,
        partySize: Number(partySize),
        tableNumber: Number(selectedTable),
        reservationStart,
        durationMinutes: Number(duration),
        specialRequest: specialRequest.trim() || null
      };

      const response = await fetch(`${API_BASE_URL}/api/reservations`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      const result: {reference: string; gatewayUrl: string} = await response.json();
      if (!result.reference || !result.gatewayUrl) throw new Error("Invalid checkout response.");
      sessionStorage.setItem("khaiReservationDeposit", result.reference);
      window.location.assign(result.gatewayUrl);
      setAvailableTables([]);
      setSelectedTable("");
      setAvailabilityChecked(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create reservation.");
      setAvailabilityChecked(false);
      setAvailableTables([]);
      setSelectedTable("");
    } finally {
      setSubmitting(false);
    }
  };

  if (receiptRef) {
    const state = receipt?.state;
    const message = state === "PAID" ? "Deposit received. Your booking is pending manager confirmation."
      : state === "REVIEW" ? "Payment received for review. Contact the restaurant before booking again."
      : state === "EXPIRED" ? "Your table hold expired. If you were charged, contact the restaurant with this reference."
      : state === "INIT_FAILED" ? "Checkout could not be opened. You may start another booking."
      : "Payment has not been verified yet. The table hold lasts up to 15 minutes.";
    return <main className="reservation-page"><section className="reservation-card" aria-live="polite">
      <h1>Reservation deposit</h1>
      <p>{receiptError || (receipt ? message : "Checking payment status...")}</p>
      {receipt && <p>Reservation #{receipt.reservationId} · Deposit ৳200</p>}
      <p>Reference: {receiptRef}</p>
      {state === "PAID" && <p>Keep this reference. During your confirmed reservation,
        enter it and your booking phone number at your table checkout to apply
        ৳200 toward one food order over ৳1,500.</p>}
      <button type="button" onClick={() => {
        sessionStorage.removeItem("khaiReservationDeposit");
        window.location.assign("/reservations");
      }}>Return to reservations</button>
    </section></main>;
  }

  return (
    <main className="reservation-page">
      <header className="reservation-header">
        <a className="reservation-logo" href="/">
          Khai<span>-</span>Dai<span className="reservation-dot">.</span>
        </a>
        <a href="/" className="reservation-back">Back to menu</a>
      </header>

      <section className="reservation-hero">
        <span className="reservation-eyebrow">YOUR TABLE AWAITS</span>
        <h1>Make a Reservation</h1>
        <p>
          Plan your visit. Choose your preferred time and reserve your table
          at Khai-Dai. A ৳200 deposit is required. Complete checkout within 15 minutes.
        </p>
      </section>

      <section className="reservation-card">
        {success ? (
          <div className="reservation-success" role="status">
            <div className="reservation-success-icon">✓</div>
            <span className="reservation-eyebrow">BOOKING RECEIVED</span>
            <h2>Thank you, {success.customerName}!</h2>
            <p>Your reservation request has been submitted successfully.</p>

            <div className="reservation-summary">
              <div>
                <span>Reservation ID</span>
                <strong>#{success.id}</strong>
              </div>
              <div>
                <span>Table</span>
                <strong>{success.tableNumber}</strong>
              </div>
              <div>
                <span>Guests</span>
                <strong>{success.partySize}</strong>
              </div>
              <div>
                <span>Date and time</span>
                <strong>{success.reservationStart.replace("T", " ")}</strong>
              </div>
              <div>
                <span>Status</span>
                <strong>{success.status}</strong>
              </div>
            </div>

            <p className="reservation-pending-note">
              Your booking is pending manager confirmation.
            </p>

            <button
              type="button"
              className="reservation-primary"
              onClick={() => window.location.assign("/")}
            >
              Return to menu
            </button>
          </div>
        ) : (
          <form onSubmit={submitReservation}>
            <div className="reservation-section-heading">
              <span>01</span>
              <div>
                <h2>Your details</h2>
                <p>Tell us who will be joining us.</p>
              </div>
            </div>

            <div className="reservation-grid">
              <label>
                Full name *
                <input
                  required
                  maxLength={100}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your full name"
                />
              </label>

              <label>
                Phone number *
                <input
                  required
                  maxLength={30}
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Your contact number"
                />
              </label>

              <label className="reservation-full">
                Email address
                <input
                  type="email" required
                  maxLength={150}
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </label>
            </div>

            <div className="reservation-section-heading">
              <span>02</span>
              <div>
                <h2>Your visit</h2>
                <p>Select the date, time and number of guests.</p>
              </div>
            </div>

            <div className="reservation-grid">
              <label>
                Reservation date *
                <input
                  required
                  type="date"
                  min={localDate(0)}
                  value={date} disabled={loadingAvailability}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setAvailabilityChecked(false);
                    setAvailableTables([]);
                    setSelectedTable("");
                    setSuccess(null);
                  }}
                />
              </label>

              <label>
                Arrival time *
                <input
                  required
                  type="time"
                  value={time} disabled={loadingAvailability}
                  onChange={(e) => {
                    setTime(e.target.value);
                    setAvailabilityChecked(false);
                    setAvailableTables([]);
                    setSelectedTable("");
                    setSuccess(null);
                  }}
                />
              </label>

              <label>
                Number of guests *
                <select
                  value={partySize} disabled={loadingAvailability}
                  onChange={(e) => {
                    setPartySize(e.target.value);
                    setAvailabilityChecked(false);
                    setAvailableTables([]);
                    setSelectedTable("");
                  }}
                >
                  {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "Guest" : "Guests"}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Reservation duration *
                <select
                  value={duration} disabled={loadingAvailability}
                  onChange={(e) => {
                    setDuration(e.target.value);
                    setAvailabilityChecked(false);
                    setAvailableTables([]);
                    setSelectedTable("");
                  }}
                >
                  <option value="60">1 hour</option>
                  <option value="90">1 hour 30 minutes</option>
                  <option value="120">2 hours</option>
                  <option value="180">3 hours</option>
                  <option value="240">4 hours</option>
                </select>
              </label>
            </div>

            <div className="reservation-availability">
              <button
                type="button"
                className="reservation-secondary"
                onClick={checkAvailability}
                disabled={loadingAvailability || submitting}
              >
                {loadingAvailability ? "Checking..." : "Check table availability"}
              </button>

              {availabilityChecked && availableTables.length > 0 && (
                <div className="reservation-table-picker">
                  <h3>Available tables</h3>
                  <p>Select one table to continue.</p>
                  <div className="reservation-table-options">
                    {availableTables.map((table) => (
                      <button
                        key={table}
                        type="button"
                        className={
                          selectedTable === String(table)
                            ? "reservation-table selected"
                            : "reservation-table"
                        }
                        onClick={() => setSelectedTable(String(table))}
                      >
                        Table {table}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="reservation-section-heading">
              <span>03</span>
              <div>
                <h2>Special requests</h2>
                <p>Anything we should know before your visit?</p>
              </div>
            </div>

            <label className="reservation-full">
              Additional notes
              <textarea
                rows={3}
                maxLength={500}
                value={specialRequest}
                onChange={(e) => setSpecialRequest(e.target.value)}
                placeholder="Special occasion, seating preferences, or other requests..."
              />
            </label>

            {error && (
              <p className="reservation-error" role="alert">{error}</p>
            )}

            <button
              type="submit"
              className="reservation-primary"
              disabled={submitting || !availabilityChecked || !selectedTable}
            >
              {submitting ? "Opening checkout..." : "Pay ৳200 reservation deposit"}
            </button>

            <p className="reservation-disclaimer">
              Your reservation is submitted as pending and requires manager
              confirmation. Table availability may change before submission.
            </p>
          </form>
        )}
      </section>

      <footer className="reservation-footer">
        Khai-Dai Restaurant · Made for memorable meals.
      </footer>
    </main>
  );
}

export default ReservationPage;