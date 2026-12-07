// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import Checklist from "../src/ReceivingChecklist";
afterEach(cleanup);
it("adds outstanding quantities by ingredient and unit and lists each PO once", () => {
  const rice = (remainingQuantity, unit = "kg") => ({ingredientId:1, ingredientName:"Rice", unit, remainingQuantity});
  const orders = [{poNumber:"PO-1",supplierId:1,supplierName:"North",items:[rice("1.25"),rice(2),rice(0)]},
    {poNumber:"PO-2",supplierId:2,supplierName:"South",items:[rice("0.75"),rice(500,"g")]}];
  const ui = render(<Checklist orders={orders} />);
  expect(ui.getByText("4 kg")).toBeTruthy();
  expect(ui.getByText("500 g")).toBeTruthy();
  expect(ui.getByText("PO-1, PO-2")).toBeTruthy();
  fireEvent.click(ui.getByText(/Incoming ingredients/));
  const filter = ui.getByRole("combobox",{name:"Delivery supplier"});
  fireEvent.change(filter,{target:{value:"1"}});
  expect(ui.getByText("3.25 kg")).toBeTruthy();
  expect(ui.queryByText("500 g")).toBeNull();
  ui.rerender(<Checklist orders={[orders[1]]} />);
  expect(ui.getByText("No remaining deliveries for this supplier.")).toBeTruthy();
  fireEvent.change(filter,{target:{value:""}});
  expect(ui.getByText("0.75 kg")).toBeTruthy();
  ui.rerender(<Checklist orders={[{poNumber:"PO-1",supplierId:1,supplierName:"North",items:[rice(0)]}]} />);
  expect(ui.container.textContent).toBe("");
});
