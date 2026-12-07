import { expect, it } from "vitest";
import { visitLoyalty } from "../src/visitLoyalty";
const phone = "01700000000";
const visit = (id, customerPhone = phone, status = "COMPLETED") => ({id, customerPhone, status});
it("counts unique completed reservations across Bangladesh mobile formats", () => {
  const label = visitLoyalty([visit(1), visit(1), visit(2, "+880 1700-000000"),
    visit(3, phone, "NO_SHOW"), visit(4, phone, "CONFIRMED")]);
  expect(label("008801700000000")).toBe("Returning guest · 2 completed visits");
  expect(label("01800000000")).toBe("");
});
it("recognizes the first and fifth visits and ignores invalid identifiers", () => {
  expect(visitLoyalty([visit(1)])(phone)).toBe("Guest loyalty · 1 completed visit");
  expect(visitLoyalty([1,2,3,4,5].map(i => visit(i)))(phone)).toBe("Regular guest · 5 completed visits");
  expect(visitLoyalty([visit(1, "123")])("123")).toBe("");
});
