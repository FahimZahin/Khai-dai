// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Coverage from "../src/LiveStaffCoverage";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("offers only signed-in staff without assignments", async () => {
  const member = {role:"WAITER", station:null, online:true, dishes:0, calls:0, orders:0};
  const rows = [
    {...member, id:1, name:"Free"},
    {...member, id:2, name:"Busy", calls:1},
    {...member, id:3, name:"Offline", online:false},
  ];
  vi.stubGlobal("fetch", vi.fn(async () => ({ok:true, json:async () => rows})));
  const ui = render(<Coverage adminKey="test" />);
  await ui.findByText("0 chefs free · 1 waiters free");
  fireEvent.click(ui.getByRole("checkbox"));
  expect(ui.getByText("Free")).toBeTruthy();
  expect(ui.queryByText("Busy")).toBeNull();
  expect(ui.queryByText("Offline")).toBeNull();
});
