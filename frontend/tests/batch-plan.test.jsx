// @vitest-environment jsdom
import React from "react";
import {cleanup,fireEvent,render,within} from "@testing-library/react";
import {afterEach,expect,it} from "vitest";
import Capacity from "../src/RecipeCapacity";
afterEach(cleanup);
it("scales a fractional recipe, reports the physical shortage and clears invalid targets",()=>{
  const ui=render(<Capacity rows={[{ingredientId:1,ingredientName:"Rice",unit:"kg",
    quantityPerServing:"0.125",currentStock:"0.310",ingredientActive:true}]}/>);
  fireEvent.click(ui.getByText("Plan ingredients for a batch"));
  const input=ui.getByLabelText("Target servings");
  fireEvent.change(input,{target:{value:"3"}});
  const row=within(ui.getByText("Rice").closest("tr"));
  expect(row.getByText("0.375 kg")).toBeTruthy();
  expect(row.getByText("0.065 kg")).toBeTruthy();
  fireEvent.change(input,{target:{value:"1.5"}});
  expect(ui.getByText("Enter a positive whole number.")).toBeTruthy();
  expect(ui.queryByText("0.065 kg")).toBeNull();
});
