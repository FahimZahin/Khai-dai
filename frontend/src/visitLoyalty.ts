type Booking = { id: number; customerPhone: string; status: string; checkedInAt?: string | null };

export function phoneKey(phone: string) {
  const compact = (phone ?? "").trim().replace(/[\s()-]/g, "");
  const bd = /^(?:(?:\+|00)?880|0)(1[3-9]\d{8})$/.exec(compact);
  return bd ? "0" + bd[1] : "";
}

export function visitIndex(bookings: Booking[]) {
  const visits = new Map<string, Set<number>>();
  for (const booking of bookings) {
    const key = phoneKey(booking.customerPhone);
    const attended = booking.status === "COMPLETED" ||
      (booking.status === "CONFIRMED" && Boolean(booking.checkedInAt));
    if (!key || !attended) continue;
    const ids = visits.get(key) ?? new Set<number>();
    ids.add(booking.id);
    visits.set(key, ids);
  }
  return visits;
}

export function visitLoyalty(bookings: Booking[]) {
  const visits = visitIndex(bookings);
  return (phone: string) => {
    const count = visits.get(phoneKey(phone))?.size ?? 0;
    if (!count) return "";
    const tier = count >= 5 ? "Regular guest" : count >= 2 ? "Returning guest" : "First recorded visit";
    if (count === 1) return tier;
    return tier + " · " + count + " recorded visits";
  };
}
