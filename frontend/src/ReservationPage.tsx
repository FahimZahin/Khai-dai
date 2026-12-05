import { useEffect, useState } from "react";
import "./ReservationPage.css";
import "./ReservationReceipt.css";
import { restaurantDate } from "./reservationDates";
import "./ReservationLookup.css";

type DepositReceipt = {
  checkedInAt?: string | null;
  reservationId: number;
  state: string;
  bookingStatus: string;
  tableNumber: number;
  partySize: number;
  reservationStart: string;
  reservationEnd: string;
};

const bookingMessages: Record<string, string> = {
  PENDING: "Your request is waiting for manager confirmation.",
  CONFIRMED: "Your table is confirmed. Your latest booking details are below.",
  CANCELLED: "Your reservation has been cancelled.",
  COMPLETED: "Your visit has been marked complete.",
  NO_SHOW: "The restaurant marked this reservation as a no-show."
};

// Reservation timestamps are restaurant-local wall times.
function receiptDateTime(value: string) {
  const [date, time] = value.split("T");
  return `${date} · ${time?.slice(0, 5) ?? ""}`;
}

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
  const [lookupInput, setLookupInput] = useState("");
  const [lookupError, setLookupError] = useState("");
  const [receiptRef, setReceiptRef] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get("deposit")
      || (window.location.hash === "#find" ? "" : sessionStorage.getItem("khaiReservationDeposit")) || "");
  const [receipt, setReceipt] = useState<DepositReceipt | null>(null);
  const [receiptError, setReceiptError] = useState("");
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInError, setCheckInError] = useState("");

  async function guestCheckIn() {
    if (!receipt || checkingIn) return;

    setCheckingIn(true);
    setCheckInError("");
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/reservations/receipt/${encodeURIComponent(receiptRef)}/check-in`,
        {method: "PUT", headers: {Accept: "application/json"}}
      );
      if (response.status === 409) {
        throw new Error("Check-in is available for a paid, confirmed booking on its arrival date. Refresh your receipt to see the latest status.");
      }
      if (response.status === 404) throw new Error("This reservation receipt could not be found.");
      if (!response.ok) throw new Error(`Check-in failed (${response.status}). Please try again.`);
      sessionStorage.setItem("khaiMenuBooking", JSON.stringify({
        reference: receiptRef,
        endsAt: Date.parse(receipt.reservationEnd + "+06:00")
      }));
      window.location.assign("/#menu");
    } catch (err) {
      setCheckInError(err instanceof TypeError
        ? "Could not reach the restaurant. Check your connection and try again."
        : err instanceof Error ? err.message : "Could not complete check-in.");
    } finally {
      setCheckingIn(false);
    }
  }

  useEffect(() => {
    // A hash-only navigation does not remount the reservation page.
    // Follow the URL when opening a receipt or using browser Back/Forward.
    function syncReceipt() {
      const ref = new URLSearchParams(window.location.hash.slice(1)).get("deposit") ?? "";
      setReceipt(null);
      setReceiptError("");
      setReceiptRef(ref);
    }
    window.addEventListener("hashchange", syncReceipt);
    return () => window.removeEventListener("hashchange", syncReceipt);
  }, []);

  function findReservation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = lookupInput.trim();
    if (!/^KR[0-9a-f]{28}$/i.test(input)) {
      setLookupError("Enter the 30-character reference from your deposit receipt. It begins with KR. A booking number such as 22 cannot be used here.");
      return;
    }
    const reference = "KR" + input.slice(2).toLowerCase();
    setLookupError("");
    window.location.hash = new URLSearchParams({deposit: reference}).toString();
  }

  useEffect(() => {
    if (!receiptRef) return;
    let active = true;
    let timer: number | undefined;
    async function refresh() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/reservation-deposits/${encodeURIComponent(receiptRef)}`,
          {cache: "no-store"});
        if (response.status === 400 || response.status === 404) {
          if (active) setReceiptError("Receipt not found. Check the original reservation link.");
          return;
        }
        if (!response.ok) throw new Error("Could not retrieve the deposit receipt.");
        const result: DepositReceipt = await response.json();
        if (!active) return;
        setReceipt(result);
        setReceiptError("");
        if (result.state === "AWAITING") {
          timer = window.setTimeout(refresh, 5000);
        } else if (result.state === "PAID" &&
                   ["PENDING", "CONFIRMED"].includes(result.bookingStatus)) {
          timer = window.setTimeout(refresh, 15000);
        }
      } catch {
        if (active) {
          setReceiptError("Could not refresh your receipt. Retrying in 15 seconds.");
          timer = window.setTimeout(refresh, 15000);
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
    const message = state === "PAID"
      ? (bookingMessages[receipt?.bookingStatus ?? ""] ?? "Deposit received.")
      : state === "REVIEW" ? "Payment received for review. Contact the restaurant before booking again."
      : state === "EXPIRED" ? "Your table hold expired. If you were charged, contact the restaurant with this reference."
      : state === "INIT_FAILED" ? "Checkout could not be opened. You may start another booking."
      : "Payment has not been verified yet. The table hold lasts up to 15 minutes.";
    return <main className="reservation-page"><section className="reservation-card" aria-live="polite">
      <h1>Your reservation</h1>
      {receipt?.state === "PAID" && receipt.bookingStatus === "CONFIRMED" &&
        (receipt.checkedInAt || receipt.reservationStart.slice(0, 10) === restaurantDate()) && (
        <div className="guest-arrival-action">
          <button type="button" disabled={checkingIn} onClick={() => void guestCheckIn()}>
            {checkingIn ? "Checking in…" : receipt.checkedInAt ? "Open menu" : "Check in & open menu"}
          </button>
          {checkInError && <p role="alert">{checkInError}</p>}
        </div>
      )}
      {receiptError && <p role="status">{receiptError}</p>}
      {receipt ? (
        <>
          <p>{message}</p>
          <dl className="reservation-receipt-grid">
            <div><dt>Reservation</dt><dd>#{receipt.reservationId}</dd></div>
            <div><dt>Deposit</dt><dd>৳200 · {receipt.state.replaceAll("_", " ")}</dd></div>
            {receipt.state === "PAID" && (
              <div><dt>Booking status</dt><dd>{receipt.bookingStatus.replaceAll("_", " ")}</dd></div>
            )}
            {receipt.checkedInAt && <div>
              <dt>Checked in · restaurant time</dt>
              <dd>{new Date(receipt.checkedInAt).toLocaleString("en-BD", {
                timeZone: "Asia/Dhaka", dateStyle: "medium", timeStyle: "short"
              })}</dd>
            </div>}
            <div><dt>Table</dt><dd>{receipt.tableNumber}</dd></div>
            <div><dt>Guests</dt><dd>{receipt.partySize}</dd></div>
            <div><dt>Arrival · restaurant time</dt><dd>{receiptDateTime(receipt.reservationStart)}</dd></div>
            <div><dt>End · restaurant time</dt><dd>{receiptDateTime(receipt.reservationEnd)}</dd></div>
          </dl>
        </>
      ) : !receiptError && <p>Checking your reservation…</p>}
      <p>Reference: {receiptRef}</p>
      <p><a className="reservation-lookup-link" href="#find">Find another reservation</a></p>
      {state === "PAID" && ["PENDING", "CONFIRMED"].includes(receipt?.bookingStatus ?? "") && <p>Keep this reference. During your confirmed reservation,
        enter it and your booking phone number at your table checkout to apply
        ৳200 toward one food order of ৳1,500 or more. Below that amount, the ৳200 is the reservation fee and the full food subtotal is due at checkout.</p>}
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
          at Khai-Dai. Pay ৳200 now to reserve. For one food order of ৳1,500 or more, this payment counts toward your bill. Below ৳1,500, it is the reservation fee. Complete booking checkout within 15 minutes.
        </p>
      </section>

      <details className="reservation-lookup" open={window.location.hash === "#find" || undefined}>
        <summary>Already booked? Find my reservation</summary>
        <form onSubmit={findReservation}>
          <label htmlFor="reservation-reference">Reservation payment reference</label>
          <div className="reservation-lookup-row">
            <input
              id="reservation-reference"
              value={lookupInput}
              onChange={event => { setLookupInput(event.target.value); setLookupError(""); }}
              placeholder="KR… from your deposit receipt"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(lookupError)}
              aria-describedby={lookupError ? "reservation-reference-error" : undefined}
            />
            <button type="submit">Find reservation</button>
          </div>
          {lookupError && <p id="reservation-reference-error" role="alert">{lookupError}</p>}
        </form>
      </details>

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
