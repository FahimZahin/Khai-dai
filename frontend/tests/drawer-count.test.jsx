// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import CashSalesCheck from "../src/CashSalesCheck";
afterEach(cleanup);
it("applies cash movements to counted sales and compares against recorded sales", () => {
  const ui = render(<CashSalesCheck expected="1500.25"/>);
  for (const [label,value] of [["Closing drawer cash","1810.25"],["Opening float","400"],
    ["Non-sales cash added","10"],["Cash removed","100"]]) {
    fireEvent.change(ui.getByLabelText(label+" (BDT)"),{target:{value}});
  }
  fireEvent.click(ui.getByText("Use calculated amount"));
  expect(ui.getByText("Balanced")).toBeTruthy();
  fireEvent.change(ui.getByLabelText("Closing drawer cash (BDT)"),{target:{value:"1"}});
  expect(ui.getByText("Use calculated amount").disabled).toBe(true);
});
