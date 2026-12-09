// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Attention from "../src/StationAttention";
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it("shows escalated pickups and unassigned tickets without counting normal work",async()=>{
  const base={station:"BEVERAGE",tableNumber:2,quantity:1,state:"READY",shared:false,chef:1};
  const tickets=[{...base,id:1,dish:"Late drink",shared:true},{...base,id:2,dish:"Fresh drink"},
    {...base,id:3,dish:"Queued dish",state:"QUEUED",chef:null}];
  vi.stubGlobal("fetch",vi.fn(async()=>({ok:true,json:async()=>({tickets})})));
  const open=vi.fn();
  const ui=render(<Attention adminKey="test" openKitchen={open}/>);
  await ui.findByText(/Late drink/);
  expect(ui.queryByText(/Fresh drink/)).toBeNull();
  expect(ui.getByText(/Queued dish/)).toBeTruthy();
  fireEvent.click(ui.getByText("View station board"));
  expect(open).toHaveBeenCalledOnce();
});
