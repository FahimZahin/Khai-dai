import { expect, it } from "vitest";
import { matchingPrep } from "../src/PrepSummary";
it("combines identical queued servings without mixing instructions, stations or cooking tickets",()=>{
  const base={station:"HOT_KITCHEN",dish:"Burger",quantity:1,extras:["Cheese","Sauce"],
    spice:"Mild",note:null,state:"QUEUED",tableNumber:2};
  const rows=[base,{...base,quantity:2,tableNumber:4,extras:["Sauce","Cheese"]},
    {...base,note:"Allergy"},{...base,spice:"Hot"},{...base,extras:[]},
    {...base,station:"COLD_KITCHEN"},{...base,state:"COOKING"}];
  const groups=matchingPrep(rows);
  expect(groups).toHaveLength(1);
  expect(groups[0].servings).toBe(3);
  expect(groups[0].tickets).toBe(2);
  expect([...groups[0].tables]).toEqual([2,4]);
});
