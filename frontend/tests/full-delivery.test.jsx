// @vitest-environment jsdom
import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import Purchasing from "../src/PurchaseOrderManagement";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("fills outstanding lines and submits edited quantities only after confirmation", async () => {
  const line = (id, remainingQuantity) => ({id, ingredientId:id, ingredientName:"Item "+id,
    unit:"kg", quantityOrdered:10, quantityReceived:10-Number(remainingQuantity),
    remainingQuantity, unitCost:1, lineTotal:10});
  const order = {id:8, poNumber:"PO-8", supplierId:1, supplierName:"North",
    status:"PARTIALLY_RECEIVED", createdAt:"2026-12-01T12:00:00Z", totalAmount:30,
    items:[line(1,"2.125"),line(2,4),line(3,0)]};
  const posts = [];
  vi.stubGlobal("fetch",vi.fn(async (url, options) => {
    if (options?.method === "POST") posts.push([url, JSON.parse(options.body)]);
    return {ok:true,json:async () => ({suppliers:[],ingredients:[],purchaseOrders:[order]})};
  }));
  const ui = render(<Purchasing adminKey="test" />);
  fireEvent.click(await ui.findByRole("button",{name:"Receive stock"}));
  fireEvent.click(ui.getByRole("button",{name:"Fill remaining quantities"}));
  const inputs = ui.getAllByPlaceholderText("Quantity received");
  expect(inputs.map(input => input.value)).toEqual(["2.125","4"]);
  expect(posts).toHaveLength(0);
  fireEvent.change(inputs[1],{target:{value:"1"}});
  fireEvent.click(ui.getByRole("button",{name:"Confirm receipt & update stock"}));
  await waitFor(() => expect(posts).toEqual([[expect.stringMatching(/\/8\/receive$/),
    {note:"",items:[{purchaseOrderItemId:1,quantity:2.125},{purchaseOrderItemId:2,quantity:1}]}]]));
});
