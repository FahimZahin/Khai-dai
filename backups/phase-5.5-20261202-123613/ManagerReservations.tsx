import { useCallback, useEffect, useState } from "react";
import "./ManagerReservations.css";
type Reservation = {
  id: number;
  tableNumber: number;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  partySize: number;
  reservationStart: string;
  reservationEnd: string;
  durationMinutes: number;
  status: "PENDING" | "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
  specialRequest: string | null;
  createdAt: string;
};
type Filter = "ALL" | Reservation["status"];
const API = `${window.location.protocol}//${window.location.hostname}:8090`;
async function errorMessage(response: Response) {
  const body = await response.text();
  try {
    const data = JSON.parse(body);
    return data.message || data.error || `Request failed (${response.status})`;
  } catch {
    return body || `Request failed (${response.status})`;
  }
}
function dateLabel(value: string) {
  return new Date(value).toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" });
}
export default function ManagerReservations({ adminKey }: { adminKey: string }) {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState<number | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const response = await fetch(`${API}/api/admin/reservations`, {
        headers: { "X-Admin-Key": adminKey, Accept: "application/json" },
        cache: "no-store"
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const data: Reservation[] = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid reservation data.");
      setReservations(data);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load reservations.");
    } finally {
      setLoading(false);
    }
  }, [adminKey]);
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 12000);
    return () => window.clearInterval(timer);
  }, [load]);
  const changeStatus = async (id: number, status: "CONFIRMED" | "CANCELLED") => {
    if (status === "CANCELLED" && !window.confirm("Cancel this reservation?")) return;
    setUpdating(id);
    setError("");
    try {
      const response = await fetch(`${API}/api/admin/reservations/${id}/status`, {
        method: "PATCH",
        headers: {
          "X-Admin-Key": adminKey,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({ status })
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const updated: Reservation = await response.json();
      setReservations(current => current.map(item => item.id === id ? updated : item));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update reservation.");
    } finally {
      setUpdating(null);
    }
  };
  const visible = reservations.filter(item => filter === "ALL" || item.status === filter);
  const pending = reservations.filter(item => item.status === "PENDING").length;
  const confirmed = reservations.filter(item => item.status === "CONFIRMED").length;
  return (
    <section className="manager-reservations">
      <div className="mr-heading">
        <div><span className="mr-eyebrow">CUSTOMER BOOKINGS</span><h2>Reservations</h2><p>Review and manage customer table bookings.</p></div>
        <button className="mr-refresh" onClick={() => void load()} disabled={loading}> {loading ? "Loading..." : "Refresh"} </button>
      </div>
      <div className="mr-stats">
        <article><span>Total reservations</span><strong>{reservations.length}</strong></article>
        <article><span>Pending confirmation</span><strong>{pending}</strong></article>
        <article><span>Confirmed</span><strong>{confirmed}</strong></article>
      </div>
      {error && <p className="mr-error" role="alert">{error}</p>}
      <div className="mr-filters">
        {(["ALL", "PENDING", "CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"] as Filter[]).map(value =>
          <button key={value} className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>
            {value === "ALL" ? "All" : value.replace("_", " ")}
          </button>
        )}
      </div>
      {loading ? <p className="mr-empty">Loading reservations...</p> :
        visible.length === 0 ? <div className="mr-empty"><h3>No reservations found</h3><p>Customer bookings will appear here.</p></div> :
        <div className="mr-list">
          {visible.map(item => (
            <article className="mr-card" key={item.id}>
              <div className="mr-card-top">
                <div><span className="mr-id">RESERVATION #{item.id}</span><h3>{item.customerName}</h3><span className={`mr-status mr-${item.status.toLowerCase()}`}>{item.status.replace("_", " ")}</span></div>
                <strong className="mr-table">Table {item.tableNumber}</strong>
              </div>
              <div className="mr-details">
                <div><span>Phone</span><strong>{item.customerPhone}</strong></div>
                <div><span>Email</span><strong>{item.customerEmail || "Not provided"}</strong></div>
                <div><span>Guests</span><strong>{item.partySize}</strong></div>
                <div><span>Duration</span><strong>{item.durationMinutes} minutes</strong></div>
                <div><span>Arrival</span><strong>{dateLabel(item.reservationStart)}</strong></div>
                <div><span>End</span><strong>{dateLabel(item.reservationEnd)}</strong></div>
              </div>
              {item.specialRequest && <div className="mr-note"><strong>Special request:</strong> {item.specialRequest}</div>}
              <div className="mr-actions">
                {item.status === "PENDING" && <>
                  <button className="mr-confirm" disabled={updating === item.id} onClick={() => void changeStatus(item.id, "CONFIRMED")}>{updating === item.id ? "Updating..." : "Confirm reservation"}</button>
                  <button className="mr-cancel" disabled={updating === item.id} onClick={() => void changeStatus(item.id, "CANCELLED")}>Cancel</button>
                </>}
                {item.status === "CONFIRMED" && <button className="mr-cancel" disabled={updating === item.id} onClick={() => void changeStatus(item.id, "CANCELLED")}>{updating === item.id ? "Updating..." : "Cancel reservation"}</button>}
              </div>
            </article>
          ))}
        </div>
      }
    </section>
  );
}
