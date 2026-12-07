import { expect, it } from "vitest";
import { salesLeaders } from "../src/dishMetrics";
const items = amounts => amounts.map((sales, i) => ({
  foodId: i, foodName: String.fromCharCode(65 + i), sales, quantitySold: 1,
}));
it("stops at exactly 80 percent using fractional taka", () => {
  expect(salesLeaders(items(["0.02", "0.08"]))).toEqual({names: ["B"], share: 80});
});
it("includes ties crossing the cutoff and excludes lower sellers", () => {
  expect(salesLeaders(items([60, 15, 15, 5, 5])).names).toEqual(["A", "B", "C"]);
  expect(salesLeaders(items([80, 10, 10]).reverse()).names).toEqual(["A"]);
});
it("includes every cutoff tie even after exactly reaching the target", () => {
  expect(salesLeaders(items([60, 20, 20])).names).toEqual(["A", "B", "C"]);
  expect(salesLeaders(items([0, 0]))).toBeNull();
  expect(salesLeaders([])).toBeNull();
});
