import { expect, it } from "vitest";
import { forecast } from "../src/SalesForecast";

it("selects the method across four prior weeks even when the last week disagrees", () => {
  const pattern = [0,10,20,30,40,50,60];
  const sales = [...pattern,...pattern,...pattern,...pattern,...Array(7).fill(30)];
  const days = sales.map((revenue,i) => ({
    date:new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10), revenue
  }));
  const result = forecast(days, "2027-01-01");
  expect(result.scores).toHaveLength(4);
  expect(result.scores[0].weekly).toBe(0);
  expect(result.scores[3].flat).toBe(0);
  expect(result.weekday).toBe(true);
  expect(result.error).toBeCloseTo(120/28);
});
