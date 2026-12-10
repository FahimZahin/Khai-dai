import { expect, it } from "vitest";
import { pickupPriority, waitingLabel } from "../src/pickupPriority";
const t = (id,shared,readySince) => ({id,shared,readySince});
it("puts shared calls first, then oldest pickups, with stable ties and missing times last within each group",()=>{
  const rows = [t(5,false,null),t(4,false,"2026-12-01T12:00Z"),t(3,true,"bad"),
    t(2,true,"2026-12-01T18:10+06:00"),t(1,true,"2026-12-01T12:10Z"),t(6,true,"2026-12-01T12:05Z")];
  expect(rows.sort(pickupPriority).map(row=>row.id)).toEqual([6,1,2,3,4,5]);
});
it("formats elapsed pickup time without treating an unknown timestamp as fresh",()=>{
  const row = t(1,true,"2026-12-01T12:00Z");
  expect(waitingLabel(row,Date.parse("2026-12-01T13:03Z"))).toBe("Waiting 1h 3m");
  expect(waitingLabel(row,Date.parse("2026-12-01T11:59Z"))).toBe("Ready just now");
  expect(waitingLabel(t(2,false,null),0)).toBe("Ready time unavailable");
});
