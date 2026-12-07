import { expect, it } from "vitest";
import { orderStockHistory } from "../src/orderStockHistory";
const rows = [
  { movementType: "ORDER_RESTORATION", note: "Restored after cancellation of order KD-123" },
  { movementType: "WASTE", note: "KD-123" },
  { movementType: "ORDER_DEDUCTION", note: "Deducted for order KD-123" },
  { movementType: "ORDER_DEDUCTION", note: null },
];
it("finds both sides of an order in ledger order and excludes manual notes", () => {
  expect(orderStockHistory(rows, " kd-123 ")).toEqual([rows[0], rows[2]]);
});
it("includes older rows without notes when browsing and handles no matches", () => {
  expect(orderStockHistory(rows, "")).toEqual([rows[0], rows[2], rows[3]]);
  expect(orderStockHistory(rows, "KD-999")).toEqual([]);
});
