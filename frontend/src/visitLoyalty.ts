type Booking = { id: number; customerPhone: string; status: string };

function phoneKey(phone: string) {
  const compact = (phone ?? "").trim().replace(/[\s()-]/g, "");
  const bd = /^(?:(?:\+|00)?880|0)(1[3-9]\d{8})$/.exec(compact);
  return bd ? "0" + bd[1] : "";
}

export function visitLoyalty(bookings: Booking[]) {
  const visits = new Map<string, Set<number>>();
  for (const booking of bookings) {
    const key = phoneKey(booking.customerPhone);
    if (!key || booking.status !== "COMPLETED") continue;
    const ids = visits.get(key) ?? new Set<number>();
    ids.add(booking.id);
    visits.set(key, ids);
  }
  return (phone: string) => {
    const count = visits.get(phoneKey(phone))?.size ?? 0;
    if (!count) return "";
    const tier = count >= 5 ? "Regular guest" : count >= 2 ? "Returning guest" : "Guest loyalty";
    return tier + " · " + count + (count === 1 ? " completed visit" : " completed visits");
  };
}
