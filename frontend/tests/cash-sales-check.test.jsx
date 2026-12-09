// @vitest-environment jsdom
import React from "react";
import { render, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import CashSalesCheck from "../src/CashSalesCheck";
afterEach(cleanup);
it("compares counts to the paisa and clears invalid results", () => {
  const ui = render(<CashSalesCheck expected="200.10" />);
  const input = ui.getByLabelText("Counted sales cash (BDT)");
  for (const [value, result] of [["200.10","Balanced"], ["200.09","Short by ৳0.01"],
    ["200.11","Over by ৳0.01"], ["0","Short by ৳200.10"], ["",""]]) {
    fireEvent.change(input, {target: {value}});
    expect(ui.getByRole("status").textContent).toBe(result);
  }
  fireEvent.change(input, {target: {value:"200.105"}});
  expect(ui.getByRole("status").textContent).toContain("two decimal places");
});
