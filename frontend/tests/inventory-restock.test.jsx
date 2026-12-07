// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Inventory from "../src/InventoryManagement";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("opens Lemon restock, focuses quantity, submits once and refreshes the alert", async () => {
  let stock = 1;
  const posts = [];

  vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
    if (options.method === "POST") {
      const body = JSON.parse(options.body);
      posts.push([url, body]);
      stock += body.quantity;
      return { ok: true };
    }
    return { ok: true, json: async () => ({
      ingredients: [{id: 7, name: "Lemon", unit: "pcs", active: true,
        currentStock: stock, reorderLevel: 20, lowStock: stock <= 20,
        updatedAt: "2026-12-07T00:00:00Z"}], recentMovements: [],
    }) };
  }));

  const ui = render(<Inventory adminKey="test" />);
  fireEvent.click(await ui.findByRole("button", { name: "+ Restock" }));

  const quantity = ui.getByRole("spinbutton", {name: "Quantity (pcs)"});
  expect(document.activeElement).toBe(quantity);
  expect(posts).toHaveLength(0);

  fireEvent.change(quantity, {target: {value: "25"}});
  fireEvent.click(ui.getByRole("button", {name: "Confirm movement"}));

  await waitFor(() => expect(ui.queryByRole("button", {name: "+ Restock"})).toBeNull());
  expect(posts).toEqual([[expect.stringMatching(/\/ingredients\/7\/movements$/),
    {type: "STOCK_IN", quantity: 25, note: ""}]]);
});
