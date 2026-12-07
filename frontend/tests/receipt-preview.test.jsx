// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Purchasing from "../src/PurchaseOrderManagement";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("previews the balance on a partial PO without posting stock", async () => {
  const item = {id:7, ingredientId:3, ingredientName:"Rice", unit:"kg",
    quantityOrdered:10, quantityReceived:6, remainingQuantity:"4.000", unitCost:50, lineTotal:500};
  const order = {id:1, poNumber:"PO-1", supplierId:2, supplierName:"North", status:"PARTIALLY_RECEIVED",
    createdAt:"2026-12-01T12:00:00Z", totalAmount:500, items:[item]};
  const fetcher = vi.fn(async () => ({ok:true,json:async () => ({
    suppliers:[], ingredients:[], purchaseOrders:[order]
  })}));
  vi.stubGlobal("fetch",fetcher);
  const ui = render(<Purchasing adminKey="test" />);
  fireEvent.click(await ui.findByRole("button",{name:"Receive stock"}));
  const input = ui.getByPlaceholderText("Quantity received");
  for (const [value,label] of [["1.125","2.875 kg still due after this receipt."],
    ["4","This line will be fully received."],["5","Enter a quantity between 0 and 4 kg."]]) {
    fireEvent.change(input,{target:{value}});
    expect(ui.getByText(label)).toBeTruthy();
  }
  fireEvent.change(input,{target:{value:""}});
  expect(ui.queryByText(/Enter a quantity between/)).toBeNull();
  expect(fetcher.mock.calls.some(([,options]) => options?.method === "POST")).toBe(false);
});
