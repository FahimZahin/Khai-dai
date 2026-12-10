// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Queue from "../src/ManagerServiceQueue";
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it("combines an exact table selection with assignment filtering and retains it after refresh", async()=>{
  const call=(id,tableNumber,assigned)=>({id,tableNumber,assigned,status:"OPEN",
    requestType:"CALL_WAITER",createdAt:new Date().toISOString()});
  let rows=[call(1,2,true),call(2,2,false),call(3,12,false)];
  vi.stubGlobal("fetch",vi.fn(async()=>({ok:true,json:async()=>rows})));
  const ui=render(<Queue adminKey="test"/>);
  await ui.findByText("Table 2 (2 open)");
  const table=ui.getByRole("combobox",{name:"Table",exact:true});
  fireEvent.change(table,{target:{value:"2"}});
  expect(ui.getAllByText("TABLE 2")).toHaveLength(2);
  expect(ui.queryByText("TABLE 12")).toBeNull();
  fireEvent.change(ui.getByRole("combobox",{name:"Show requests"}),{target:{value:"unassigned"}});
  expect(ui.getAllByText("TABLE 2")).toHaveLength(1);
  rows=[call(3,12,false)];
  fireEvent.click(ui.getByRole("button",{name:"Refresh"}));
  await ui.findByText("Table 2 (0 open)");
  expect(table.value).toBe("2");
  expect(ui.queryByText("TABLE 12")).toBeNull();
});
