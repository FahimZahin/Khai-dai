// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Queue from "../src/ManagerServiceQueue";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("filters open calls by assignment and age while keeping the full queue available", async () => {
  const now = Date.now();
  const call = (id, age, assigned, status = "OPEN") => ({
    id, tableNumber: id, assigned, status, requestType: "CALL_WAITER",
    createdAt: new Date(now - age * 60000).toISOString(),
  });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, json: async () => [call(1, 10, true), call(2, 2, false), call(3, 20, false, "COMPLETED")],
  }));
  const ui = render(<Queue adminKey="test" />);
  await ui.findByText("TABLE 1");
  const select = ui.getByRole("combobox", {name: "Show requests"});

  fireEvent.change(select, {target: {value: "unassigned"}});
  expect(ui.queryByText("TABLE 1")).toBeNull();
  expect(ui.getByText("TABLE 2")).toBeTruthy();

  fireEvent.change(select, {target: {value: "critical"}});
  expect(ui.getByText("TABLE 1")).toBeTruthy();
  expect(ui.queryByText("TABLE 2")).toBeNull();

  fireEvent.change(select, {target: {value: "all"}});
  expect(ui.getByText("TABLE 2")).toBeTruthy();
  expect(ui.queryByText("TABLE 3")).toBeNull();
});
