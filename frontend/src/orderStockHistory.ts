type Movement = { movementType: string; note: string | null };
export function orderStockHistory<T extends Movement>(rows: T[], order: string) {
  const query = order.trim().toLowerCase();
  return rows.filter(row =>
    (row.movementType === "ORDER_DEDUCTION" || row.movementType === "ORDER_RESTORATION") &&
    (!query || (row.note ?? "").toLowerCase().includes(query))
  );
}
