const dhakaDate = new Intl.DateTimeFormat("en", {
  timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit"
});

export function restaurantDate(now = new Date()): string {
  const parts = dhakaDate.formatToParts(now);
  const value = (field: "year" | "month" | "day") =>
    parts.find(part => part.type === field)!.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function reservationsOnDate<T extends {reservationStart: string}>(
  rows: T[], date: string | null
): T[] {
  if (date === null) return rows;
  // Spring returns restaurant-local LocalDateTime. Preserve its calendar date.
  return rows.filter(row => row.reservationStart.slice(0, 10) === date);
}