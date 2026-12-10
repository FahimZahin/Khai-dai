import { expect, it } from "vitest";
import { capacity } from "../src/RecipeCapacity";
const row = (ingredientName,currentStock,quantityPerServing,ingredientActive=true) =>
  ({ingredientName,currentStock,quantityPerServing,ingredientActive});
it("calculates whole servings exactly and lists tied limiting ingredients",()=>{
  expect(capacity([row("Oil","0.300","0.100"),row("Rice",1,0.3),row("Salt",1,0.01)]))
    .toEqual({servings:"3",names:["Oil","Rice"]});
});
it("distinguishes unavailable data from an inactive or exhausted ingredient",()=>{
  expect(capacity([])).toBeNull();
  expect(capacity([row("Rice",10,0)])).toBeNull();
  expect(capacity([row("Rice","",1)])).toBeNull();
  expect(capacity([row("Oil",10,1,false),row("Rice",0,1)]))
    .toEqual({servings:"0",names:["Oil (inactive)","Rice"]});
});
