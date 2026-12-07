// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import Checklist from "../src/ReceivingChecklist";
afterEach(cleanup);
it("adds outstanding quantities by ingredient and unit and lists each PO once", () => {
  const rice = (remainingQuantity, unit = "kg") => ({ingredientId:1, ingredientName:"Rice", unit, remainingQuantity});
  const orders = [{poNumber:"PO-1",items:[rice("1.25"),rice(2),rice(0)]},
    {poNumber:"PO-2",items:[rice("0.75"),rice(500,"g")]}];
  const ui = render(<Checklist orders={orders} />);
  expect(ui.getByText("4 kg")).toBeTruthy();
  expect(ui.getByText("500 g")).toBeTruthy();
  expect(ui.getByText("PO-1, PO-2")).toBeTruthy();
  ui.rerender(<Checklist orders={[{poNumber:"PO-1",items:[rice(0)]}]} />);
  expect(ui.container.textContent).toBe("");
});
