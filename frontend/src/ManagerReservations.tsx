import { Rewards } from "./ManagerRecords";
import { useCallback, useEffect, useState } from "react";
import "./ManagerReservations.css";
import TurnoverNotice from "./TurnoverNotice";
import LoyaltyOverview from "./LoyaltyOverview";
import { phoneKey, visitLoyalty } from "./visitLoyalty";
import "./ReservationDateFilter.css";
import { restaurantDate, reservationsOnDate } from "./reservationDates";

type Status =
  | "PENDING"
  | "CONFIRMED"
  | "CANCELLED"
  | "COMPLETED"
  | "NO_SHOW";

type Reservation = {
  checkedInAt?: string | null;
  depositReference?: string | null;
  depositCreditOrderNumber?: string | null;
  depositState?: string | null;
  id: number;
  tableNumber: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  partySize: number;
  reservationStart: string;
  reservationEnd: string;
  durationMinutes: number;
  status: Status;
  specialRequest: string | null;
  createdAt: string;
};

type Filter = "ALL" | "AWAITING_ARRIVAL" | "SEATED" | Status;

type EditForm = {
  tableNumber: string;
  date: string;
  time: string;
  durationMinutes: string;
};

const API =
  `${window.location.protocol}//${window.location.hostname}:8090`;

async function getError(response: Response): Promise<string> {
  const body = await response.text();

  try {
    const data = JSON.parse(body);
    return data.message || data.detail || data.error ||
      `Request failed (${response.status})`;
  } catch {
    return body || `Request failed (${response.status})`;
  }
}

function dateLabel(value: string) {
  return new Date(value).toLocaleString("en-BD", {
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function editValues(item: Reservation): EditForm {
  const [date, time] = item.reservationStart.split("T");

  return {
    tableNumber: String(item.tableNumber),
    date,
    time: time.slice(0, 5),
    durationMinutes: String(item.durationMinutes)
  };
}

import TableCapacity from "./TableCapacity";

export default function ManagerReservations({
  adminKey, initialFilter = "ALL"
}: {
  initialFilter?: "ALL" | "PENDING";
  adminKey: string;
}) {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [dateMode, setDateMode] = useState<"all" | "today" | "custom">("all");
  const [clock, setClock] = useState(Date.now);
  const [today, setToday] = useState(() => restaurantDate());
  const [customDate, setCustomDate] = useState(() => restaurantDate());

  useEffect(() => {
    const updateDay = () => { setClock(Date.now()); setToday(restaurantDate()); };
    const timer = window.setInterval(updateDay, 30000);
    window.addEventListener("focus", updateDay);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", updateDay);
    };
  }, []);
  const [search, setSearch] = useState("");
  const [copyResult, setCopyResult] = useState<{id: number; message: string} | null>(null);

  async function copyReference(item: Reservation) {
    if (!item.depositReference) return;
    try {
      await navigator.clipboard.writeText(item.depositReference);
      setCopyResult({id: item.id, message: "Copied"});
    } catch {
      setCopyResult({id: item.id, message: "Select the reference and copy it manually."});
    }
  }
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [form, setForm] = useState<EditForm>({
    tableNumber: "",
    date: "",
    time: "",
    durationMinutes: "90"
  });

  const load = useCallback(async () => {
    try {
      const response = await fetch(`${API}/api/admin/reservations`, {
        headers: {
          "X-Admin-Key": adminKey,
          Accept: "application/json"
        },
        cache: "no-store"
      });

      if (!response.ok) throw new Error(await getError(response));

      const data: Reservation[] = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("Invalid reservation data.");
      }

      setReservations(data);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load reservations."
      );
    } finally {
      setLoading(false);
    }
  }, [adminKey]);

  useEffect(() => {
    void load();

    const timer = window.setInterval(() => {
      void load();
    }, 12000);

    return () => window.clearInterval(timer);
  }, [load]);

  const changeStatus = async (
    id: number,
    status: "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW"
  ) => {
    const confirmations: Partial<Record<Status, string>> = {
      CANCELLED: "Are you sure you want to cancel this reservation?",
      COMPLETED: "Mark this reservation as completed?",
      NO_SHOW: "Mark this customer as a no-show?"
    };
    const confirmation = confirmations[status];
    if (confirmation && !window.confirm(confirmation)) return;

    setUpdating(id);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/admin/reservations/${id}/status`,
        {
          method: "PATCH",
          headers: {
            "X-Admin-Key": adminKey,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({ status })
        }
      );

      if (!response.ok) throw new Error(await getError(response));

      const updated: Reservation = await response.json();

      setReservations(current =>
        current.map(item => item.id === id ? updated : item)
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update reservation."
      );
    } finally {
      setUpdating(null);
    }
  };

  const checkIn = async (id: number) => {
    setUpdating(id);
    setError("");
    try {
      const response = await fetch(`${API}/api/admin/reservations/${id}/check-in`, {
        method: "PUT", headers: {"X-Admin-Key": adminKey, Accept: "application/json"}
      });
      if (!response.ok) throw new Error(await getError(response));
      const updated: Reservation = await response.json();
      setReservations(current => current.map(row => row.id === id ? updated : row));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check in this guest.");
    } finally {
      setUpdating(null);
    }
  };

  const openEditor = (item: Reservation) => {
    setEditing(item);
    setForm(editValues(item));
    setError("");
  };

  const saveReschedule = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!editing) return;

    const start = `${form.date}T${form.time}:00`;
    const selectedDate = new Date(start);

    if (
      Number.isNaN(selectedDate.getTime()) ||
      selectedDate.getTime() <= Date.now()
    ) {
      setError("Please select a valid future date and time.");
      return;
    }

    const duration = Number(form.durationMinutes);
    const table = Number(form.tableNumber);

    if (
      !Number.isInteger(table) ||
      table < 1 ||
      ![30, 60, 90, 120, 180, 240].includes(duration)
    ) {
      setError("Please select a valid table and duration.");
      return;
    }

    setUpdating(editing.id);
    setError("");

    try {
      const response = await fetch(
        `${API}/api/admin/reservations/${editing.id}/reschedule`,
        {
          method: "PATCH",
          headers: {
            "X-Admin-Key": adminKey,
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            tableNumber: table,
            reservationStart: start,
            durationMinutes: duration
          })
        }
      );

      if (!response.ok) throw new Error(await getError(response));

      const updated: Reservation = await response.json();

      setReservations(current =>
        current.map(item => item.id === updated.id ? updated : item)
      );

      setEditing(null);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to reschedule."
      );
    } finally {
      setUpdating(null);
    }
  };

  const selectedDate = dateMode === "today" ? today : dateMode === "custom" ? customDate : null;
  const [guestPhone, setGuestPhone] = useState("");

  const key = phoneKey(guestPhone);

  const scoped = guestPhone
    ? reservations.filter(r =>
        key && phoneKey(r.customerPhone) === key
      )
    : reservations;

  const datedReservations = reservationsOnDate(
    scoped,
    selectedDate
  );
  const loyaltyLabel = visitLoyalty(reservations);
  const visible = datedReservations.filter(item => {
    const matchesFilter = filter === "SEATED"
      ? item.status === "CONFIRMED" && Boolean(item.checkedInAt)
      : filter === "AWAITING_ARRIVAL"
      ? item.status === "CONFIRMED" && !item.checkedInAt
      : filter === "ALL" || item.status === filter;

    const term = search.trim().toLowerCase();

    const matchesSearch =
      !term ||
      String(item.id).includes(term) ||
      item.depositReference?.toLowerCase().includes(term) ||
      item.depositCreditOrderNumber?.toLowerCase().includes(term) ||
      item.customerName.toLowerCase().includes(term) ||
      item.customerPhone.toLowerCase().includes(term) ||
      String(item.tableNumber).includes(term);

    return matchesFilter && matchesSearch;
  });

  if (filter === "AWAITING_ARRIVAL") {
    visible.sort((a, b) => a.reservationStart.localeCompare(b.reservationStart) || a.id - b.id);
  }

  if (filter === "SEATED") visible.sort((a, b) => a.tableNumber - b.tableNumber || a.id - b.id);

  const pending = datedReservations.filter(
    item => item.status === "PENDING"
  ).length;

  const confirmed = datedReservations.filter(
    item => item.status === "CONFIRMED"
  ).length;
  const completed = datedReservations.filter(
    item => item.status === "COMPLETED"
  ).length;
  const noShow = datedReservations.filter(
    item => item.status === "NO_SHOW"
  ).length;

  return (
    <section className="manager-reservations">
      <div className="mr-heading">
        <div>
          <span className="mr-eyebrow">CUSTOMER BOOKINGS</span>
          <h2>Reservations</h2>
          <p>Review and manage customer table bookings.</p>
        </div>

        <button
          className="mr-refresh"
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? "Loading..." : "Refresh"}
        </button>
      </div>

      <Rewards
        adminKey={adminKey}
        onGuest={value => {
          setGuestPhone(value);

          if (value) {
            setSearch("");
            setFilter("ALL");
            setDateMode("all");
          }
        }}
      />

      {guestPhone && (
        <p role="status">
          Showing reservations for {guestPhone} only
        </p>
      )}
      <TableCapacity adminKey={adminKey} />
      {!loading && !error && <LoyaltyOverview bookings={scoped} />}
      <div className="mr-date-toolbar" role="group" aria-label="Filter by arrival date">
        <span className="mr-date-label">Arrival date</span>
        <div className="mr-date-options">
          <button type="button" aria-pressed={dateMode === "all"}
            onClick={() => setDateMode("all")}>All dates</button>
          <button type="button" aria-pressed={dateMode === "today"}
            onClick={() => { setToday(restaurantDate()); setDateMode("today"); }}>Today</button>
          <button type="button" aria-pressed={dateMode === "custom"}
            onClick={() => setDateMode("custom")}>Choose date</button>
        </div>
        {dateMode === "custom" && (
          <input type="date" aria-label="Reservation arrival date" value={customDate}
            onChange={e => setCustomDate(e.target.value)} />
        )}
      </div>

      <div className="mr-stats">
        <article>
          <span>Total reservations</span>
          <strong>{datedReservations.length}</strong>
        </article>
        <article>
          <span>Pending confirmation</span>
          <strong>{pending}</strong>
        </article>
        <article>
          <span>Confirmed</span>
          <strong>{confirmed}</strong>
        </article>
        <article>
          <span>Completed</span>
          <strong>{completed}</strong>
        </article>
        <article>
          <span>No-show</span>
          <strong>{noShow}</strong>
        </article>
      </div>

      {error && <p className="mr-error" role="alert">{error}</p>}

      <input
        className="mr-search"
        type="search"
        placeholder="Search booking, customer, phone, table, KR reference or KD order..."
        value={search}
        onChange={event => setSearch(event.target.value)}
      />

      <div className="mr-filters">
        {(
          ["ALL", "PENDING", "CONFIRMED", "CANCELLED",
           "COMPLETED", "NO_SHOW", "AWAITING_ARRIVAL", "SEATED"] as Filter[]
        ).map(value => (
          <button
            key={value}
            aria-pressed={filter === value}
            className={filter === value ? "active" : ""}
            onClick={() => {
              setFilter(value);
              if (value === "SEATED") { setClock(Date.now()); setDateMode("all"); }
              if (value === "AWAITING_ARRIVAL") {
                setToday(restaurantDate());
                setDateMode("today");
              }
            }}
          >
            {value === "SEATED" ? "Seated" : value === "AWAITING_ARRIVAL" ? "Awaiting arrival" : value === "ALL" ? "All" : value.replace("_", " ")}
          </button>
        ))}
      </div>

      {filter === "SEATED" && !loading && !error && (
        <p className="mr-seated-summary">Matching tables: <strong>{new Set(visible.map(r => r.tableNumber)).size}</strong> · Guests: <strong>{visible.reduce((sum, r) => sum + r.partySize, 0)}</strong></p>
      )}

      {loading ? (
        <p className="mr-empty">Loading reservations...</p>
      ) : visible.length === 0 ? (
        <div className="mr-empty">
          <h3>No reservations found</h3>
          <p>{dateMode === "custom" && !customDate
            ? "Choose an arrival date to see bookings."
            : "Try another arrival date, search or status."}</p>
        </div>
      ) : (
        <div className="mr-list">
          {visible.map(item => (
            <article className="mr-card" key={item.id}>
              <div className="mr-card-top">
                <div>
                  <div className="mr-reference-line">
                    <span className="mr-id">RESERVATION #{item.id}</span>
                    {item.depositReference && (
                      <>
                        <code className="mr-deposit-reference" title="Reservation payment reference">
                          {item.depositReference}
                        </code>
                        <button type="button" className="mr-copy-reference"
                          aria-label={`Copy payment reference for reservation ${item.id}`}
                          onClick={() => void copyReference(item)}>
                          Copy
                        </button>
                        {copyResult?.id === item.id && (
                          <span className="mr-copy-feedback" role="status">{copyResult.message}</span>
                        )}
                      </>
                    )}
                  </div>
                  <h3>{item.customerName}</h3>
                  {filter === "SEATED" && <TurnoverNotice end={item.reservationEnd} now={clock} />}
                  {loyaltyLabel(item.customerPhone) && <small className="mr-loyalty">{loyaltyLabel(item.customerPhone)}</small>}
                  <span className={`mr-status mr-${item.status.toLowerCase()}`}>
                    {item.status.replace("_", " ")}
                    {item.depositState && ` · Deposit ${item.depositState}`}
                  </span>
                </div>

                <strong className="mr-table">
                  Table {item.tableNumber}
                  {item.checkedInAt && <small className="mr-arrived">
                    Checked in at {new Date(item.checkedInAt).toLocaleTimeString("en-BD", {
                      timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit"
                    })}
                  </small>}
                </strong>
              </div>

              <div className="mr-details">
                <div>
                  <span>Phone</span>
                  <strong>{item.customerPhone}</strong>
                </div>
                <div>
                  <span>Email</span>
                  <strong>{item.customerEmail || "Not provided"}</strong>
                </div>
                <div>
                  <span>Guests</span>
                  <strong>{item.partySize}</strong>
                </div>
                <div>
                  <span>Duration</span>
                  <strong>{item.durationMinutes} minutes</strong>
                </div>
                <div>
                  <span>Arrival</span>
                  <strong>{dateLabel(item.reservationStart)}</strong>
                </div>
                <div>
                  <span>End</span>
                  <strong>{dateLabel(item.reservationEnd)}</strong>
                </div>
              </div>

              {item.depositState === "PAID" && (
                <div className="mr-food-credit">
                  <span className="mr-food-credit-label">Food bill credit</span>
                  {item.depositCreditOrderNumber ? (
                    <>
                      <strong>৳200 applied</strong>
                      <code title="Food order that used this deposit">
                        {item.depositCreditOrderNumber}
                      </code>
                    </>
                  ) : (
                    <span>৳200 · Not applied to a food order</span>
                  )}
                </div>
              )}

              {item.specialRequest && (
                <div className="mr-note">
                  <strong>Special request:</strong> {item.specialRequest}
                </div>
              )}

              <div className="mr-actions">
                {(item.status === "PENDING" ||
                  item.status === "CONFIRMED") && (
                  <button
                    className="mr-edit"
                    disabled={updating === item.id}
                    onClick={() => openEditor(item)}
                  >
                    Reschedule
                  </button>
                )}

                {item.status === "PENDING" && (
                  <>
                    <button
                      className="mr-confirm"
                      disabled={updating === item.id}
                      onClick={() => void changeStatus(item.id, "CONFIRMED")}
                    >
                      Confirm reservation
                    </button>

                    <button
                      className="mr-cancel"
                      disabled={updating === item.id}
                      onClick={() => void changeStatus(item.id, "CANCELLED")}
                    >
                      Cancel
                    </button>
                  </>
                )}

                {item.status === "CONFIRMED" && !item.checkedInAt &&
                  item.reservationStart.slice(0,10) === today && (
                  <button type="button" className="mr-check-in"
                    disabled={updating === item.id} onClick={() => void checkIn(item.id)}>
                    {updating === item.id ? "Updating..." : "Check in"}
                  </button>
                )}

                {item.status === "CONFIRMED" && (
                  <>
                    <button
                      className="mr-complete"
                      disabled={updating === item.id}
                      onClick={() => void changeStatus(item.id, "COMPLETED")}
                    >
                      {updating === item.id ? "Updating..." : "Mark completed"}
                    </button>
                    {!item.checkedInAt && <button
                      className="mr-no-show"
                      disabled={updating === item.id}
                      onClick={() => void changeStatus(item.id, "NO_SHOW")}
                    >
                      Mark no-show
                    </button>}
                    <button
                      className="mr-cancel"
                      disabled={updating === item.id}
                      onClick={() => void changeStatus(item.id, "CANCELLED")}
                    >
                      Cancel reservation
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <div className="mr-modal-backdrop">
          <form className="mr-edit-form" onSubmit={saveReschedule}>
            <h3>Reschedule reservation #{editing.id}</h3>
            <p>{editing.customerName} · {editing.customerPhone}</p>

            <label>
              Table number
              <select
                required
                value={form.tableNumber}
                onChange={event =>
                  setForm({ ...form, tableNumber: event.target.value })
                }
              >
                {Array.from({ length: 8 }, (_, index) => index + 1).map(n => (
                  <option key={n} value={n}>Table {n}</option>
                ))}
              </select>
            </label>

            <label>
              Reservation date
              <input
                required
                type="date"
                min={new Date().toLocaleDateString("en-CA")}
                value={form.date}
                onChange={event =>
                  setForm({ ...form, date: event.target.value })
                }
              />
            </label>

            <label>
              Arrival time
              <input
                required
                type="time"
                value={form.time}
                onChange={event =>
                  setForm({ ...form, time: event.target.value })
                }
              />
            </label>

            <label>
              Duration
              <select
                value={form.durationMinutes}
                onChange={event =>
                  setForm({ ...form, durationMinutes: event.target.value })
                }
              >
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
                <option value="90">1 hour 30 minutes</option>
                <option value="120">2 hours</option>
                <option value="180">3 hours</option>
                <option value="240">4 hours</option>
              </select>
            </label>

            <p className="mr-edit-note">
              The system will reject conflicting reservations.
            </p>

            <div className="mr-actions">
              <button
                type="submit"
                className="mr-confirm"
                disabled={updating === editing.id}
              >
                {updating === editing.id ? "Saving..." : "Save changes"}
              </button>

              <button
                type="button"
                className="mr-cancel"
                onClick={() => {
                  setEditing(null);
                  setError("");
                }}
                disabled={updating === editing.id}
              >
                Close
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}