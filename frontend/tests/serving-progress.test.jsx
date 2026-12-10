// @vitest-environment jsdom
import React from "react";
import {cleanup, render} from "@testing-library/react";
import {afterEach, expect, it} from "vitest";
import Progress from "../src/ServingProgress";
afterEach(cleanup);
it("tracks servings across partial and complete deliveries",()=>{
  const items=[{quantity:2,kitchenState:"SERVED"},{quantity:1,kitchenState:"READY"}];
  const ui=render(<Progress items={items} status="READY"/>);
  expect(ui.getByText("2 of 3 servings delivered")).toBeTruthy();
  expect(ui.getByRole("progressbar").max).toBe(3);
  ui.rerender(<Progress items={[{quantity:3,kitchenState:"SERVED"}]} status="SERVED"/>);
  expect(ui.getByRole("progressbar").value).toBe(3);
});
it("hides incomplete legacy data and cancelled orders",()=>{
  const ui=render(<Progress items={[{quantity:1}]} status="READY"/>);
  expect(ui.queryByRole("progressbar")).toBeNull();
  ui.rerender(<Progress items={[{quantity:1,kitchenState:"READY"}]} status="CANCELLED"/>);
  expect(ui.queryByRole("progressbar")).toBeNull();
});
