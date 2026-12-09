import { expect, it } from "vitest";
import { dishMix } from "../src/dishMix";
const dish = (foodName,quantitySold,sales) => ({foodName,quantitySold,sales,foodId:1});
it("uses a median volume and serving-weighted spend across all four groups", () => {
  const result = dishMix([dish("A",10,1000),dish("B",8,80),dish("C",2,200),dish("D",1,10)]);
  expect(result.median).toBe(5);
  expect(result.average).toBeCloseTo(1290/21);
  expect(result.groups.map(g=>g.names)).toEqual([["A"],["B"],["C"],["D"]]);
});
it("handles ties, zero servings and a single selling dish", () => {
  expect(dishMix([dish("A",1,10),dish("X",0,0)])).toBeNull();
  expect(dishMix([dish("B",1,"10.25"),dish("A",1,"10.25")]).groups[0].names).toEqual(["A","B"]);
});
