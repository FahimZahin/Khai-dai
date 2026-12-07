import { expect, it } from "vitest";
import { forecast } from "../src/SalesForecast";
const rows = values => values.map((revenue, i) => ({
  date: "2026-11-" + String(i + 1).padStart(2, "0"), revenue
}));
it("includes zero days and excludes the current and future days", () => {
  const r = forecast(rows([0, "30", 0, 999, 999]), "2026-11-04");
  expect(r.week[0]).toEqual({date:"2026-11-04", value:10});
  expect(r.week[6].date).toBe("2026-11-10");
  expect(r.error).toBeNull();
});
it("selects weekly recurrence only when it wins the historical comparison", () => {
  const week = [0, 10, 20, 30, 40, 50, 60];
  const r = forecast(rows([...week, ...week]), "2026-12-01");
  expect(r.week.map(d => d.value)).toEqual(week);
  expect(r.weekday).toBe(true);
  expect(r.error).toBe(0);
  expect(forecast(rows([...week, ...Array(7).fill(30)]), "2026-12-01").weekday).toBe(false);
});
it("rejects short and incomplete series", () => {
  expect(forecast(rows([1, 2]), "2026-12-01")).toBeNull();
  expect(forecast(rows([1, 2, 3, 4]).slice(0, 2).concat(rows([1,2,3,4])[3]), "2026-12-01")).toBeNull();
});
