import { expect, it } from "vitest";
import { summarizeUsage } from "../src/OrderUsage";
it("nets partial restorations in thousandths and keeps units separate", () => {
  const row = (movementType, quantityChange, unit="kg") => ({
    ingredientId:1, ingredientName:"Rice", unit, movementType, quantityChange
  });
  const result = summarizeUsage([
    row("ORDER_DEDUCTION","-0.105"), row("ORDER_RESTORATION","0.025"),
    row("WASTE",-9), row("ORDER_RESTORATION",2,"pcs")
  ]);
  expect(result.map(g => [g.unit,g.used,g.restored,g.used-g.restored]))
    .toEqual([["kg",105,25,80],["pcs",0,2000,-2000]]);
  expect(summarizeUsage([])).toEqual([]);
});
