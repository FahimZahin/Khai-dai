import { expect, it } from "vitest";
import { pendingQueue } from "../src/pendingQueue";
const ticket = (id, createdAt, status = "PENDING") => ({ id, createdAt, status });
it("puts the oldest pending order first across offsets without changing the source list", () => {
  const rows = [ticket(3,"2026-12-07T12:00:00+06:00"), ticket(2,"2026-12-07T05:59:00Z"),
    ticket(1,"2026-12-07T05:00:00Z","READY")];
  expect(pendingQueue(rows).map(r => r.id)).toEqual([2,3]);
  expect(rows.map(r => r.id)).toEqual([3,2,1]);
});
it("breaks ties by ID and places missing dates last", () => {
  const date = "2026-12-07T05:00:00Z";
  expect(pendingQueue([ticket(1,""),ticket(3,date),ticket(2,date)]).map(r => r.id)).toEqual([2,3,1]);
  expect(pendingQueue([])).toEqual([]);
});
