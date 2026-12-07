import { expect, it } from "vitest";
import { visitLoyalty } from "../src/visitLoyalty";
const phone = "01700000000";
const visit = (id, customerPhone = phone, status = "COMPLETED") => ({id, customerPhone, status});
it("counts unique completed reservations across Bangladesh mobile formats", () => {
  const label = visitLoyalty([visit(1), visit(1), visit(2, "+880 1700-000000"),
    visit(3, phone, "NO_SHOW"), visit(4, phone, "CONFIRMED")]);
  expect(label("008801700000000")).toBe("Returning guest · 2 recorded visits");
  expect(label("01800000000")).toBe("");
});
it("recognizes the first and fifth visits and ignores invalid identifiers", () => {
  expect(visitLoyalty([visit(1)])(phone)).toBe("First recorded visit");
  expect(visitLoyalty([1,2,3,4,5].map(i => visit(i)))(phone)).toBe("Regular guest · 5 recorded visits");
  expect(visitLoyalty([visit(1, "123")])("123")).toBe("");
});

it("counts check-in immediately, once per booking, and skips unattended bookings", () => {
  const arrived = {...visit(2, phone, "CONFIRMED"), checkedInAt: "2026-12-05T12:00:00Z"};
  const bookings = [visit(1), arrived, visit(3, phone, "CONFIRMED"),
    {...arrived, id: 4, status: "NO_SHOW"}, {...arrived, id: 5, status: "CANCELLED"}];
  expect(visitLoyalty(bookings)(phone)).toBe("Returning guest · 2 recorded visits");
  expect(visitLoyalty([...bookings, visit(2)])(phone)).toBe("Returning guest · 2 recorded visits");
});
