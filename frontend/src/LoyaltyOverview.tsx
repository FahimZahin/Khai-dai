import "./LoyaltyOverview.css";
import { useMemo } from "react";
import { visitIndex } from "./visitLoyalty";

type Booking = Parameters<typeof visitIndex>[0][number] & {customerName: string};

export default function LoyaltyOverview({bookings}: {bookings: Booking[]}) {
  const guests = useMemo(() => {
    const byId = new Map(bookings.map(b => [b.id,b.customerName]));
    return Array.from(visitIndex(bookings), ([phone,ids]) => {
      const latest = Array.from(ids).reduce((a,b) => Math.max(a,b));
      return {phone, name:byId.get(latest) || "Guest", count:ids.size};
    });
  },[bookings]);
  const returning = guests.filter(g => g.count >= 2 && g.count < 5).length;
  const regular = guests.filter(g => g.count >= 5).length;
  const close = guests.filter(g => g.count === 4).sort((a,b) => a.name.localeCompare(b.name));
  return <details className="loyalty-overview">
    <summary>Guest loyalty overview</summary>
    <p>Across all loaded reservations, grouped by booking phone. Each attended booking counts once.</p>
    <div className="mr-stats">
      <article><span>First visit</span><strong>{guests.length-returning-regular}</strong></article>
      <article><span>Returning (2–4 visits)</span><strong>{returning}</strong></article>
      <article><span>Regular (5+ visits)</span><strong>{regular}</strong></article>
    </div>
    <h4>One visit away from regular</h4>
    {close.length ? <ul>{close.map(g => <li key={g.phone}>{g.name} · phone ending {g.phone.slice(-4)}</li>)}</ul>
      : <p>No guests currently have four recorded visits.</p>}
  </details>;
}
