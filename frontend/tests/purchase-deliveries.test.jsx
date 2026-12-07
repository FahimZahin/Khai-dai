// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render } from "@testing-library/react";
import Purchasing from "../src/PurchaseOrderManagement";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("keeps outstanding and partially received orders, then restores full history", async () => {
  const purchaseOrders = ["ORDERED","PARTIALLY_RECEIVED","RECEIVED","CANCELLED"].map((status,i) => ({
    id:i+1, poNumber:"PO-"+i, supplierName:"Supplier", status, items:[],
    createdAt:"2026-12-01T12:00:00Z", totalAmount:100
  }));
  vi.stubGlobal("fetch",vi.fn(async () => ({ok:true,json:async () => ({
    suppliers:[], ingredients:[], purchaseOrders
  })})));
  const ui = render(<Purchasing adminKey="test" />);
  await ui.findByText("PO-3");
  const toggle = ui.getByRole("checkbox",{name:"Awaiting delivery only"});
  fireEvent.click(toggle);
  expect(ui.getAllByText(/^PO-/).map(el => el.textContent)).toEqual(["PO-0","PO-1"]);
  fireEvent.click(toggle);
  expect(ui.getAllByText(/^PO-/)).toHaveLength(4);
});
