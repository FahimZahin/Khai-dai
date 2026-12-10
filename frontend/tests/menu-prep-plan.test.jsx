import { expect,it } from "vitest";
import { planMenu } from "../src/MenuPrepPlan";
const foods=[{id:1,name:"Rice bowl"},{id:2,name:"Pilaf"}];
const rows=foods.map(f=>({foodId:f.id,ingredientId:7,ingredientName:"Rice",unit:"kg",
  currentStock:"1.000",quantityPerServing:"0.125",ingredientActive:true}));
it("adds demand across dishes and counts shared stock once",()=>{
  const plan=planMenu(foods,rows,{1:"4",2:"5"});
  expect(plan.error).toBe("");
  expect(plan.totals.get(7)).toMatchObject({needed:1125n,stock:1000n});
});
it("flags a selected dish without a recipe or a fractional target",()=>{
  expect(planMenu(foods,rows.slice(0,1),{2:"1"}).error).toContain("Pilaf");
  expect(planMenu(foods,rows,{1:"1.5"}).error).toContain("whole servings");
});
