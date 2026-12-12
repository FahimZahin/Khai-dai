// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import StationBoard from "../src/StationBoard";
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("labels parcels for packing without a table", async () => {
  const ticket = {
    id:8,
    orderNumber:"KD-8",
    tableNumber:null,
    station:"GRILL",
    dish:"Burger",
    quantity:1,
    extras:[],
    spice:"",
    state:"QUEUED",
    shared:false
  };

  vi.stubGlobal("fetch",async()=>({
    ok:true,
    json:async()=>({tickets:[ticket],chefs:[]})
  }));

  const ui = render(
    <StationBoard role="chef" credential="session" />
  );

  expect(
    await ui.findByText(/TAKEAWAY - Pack separately/)
  ).toBeTruthy();
});

it.each([
  ["chef", "QUEUED", "Start dish", "COOKING"],
  ["chef", "COOKING", "Ready for pickup", "READY"],
  ["waiter", "READY", "Mark dish served", "SERVED"],
])("%s advances a %s dish using its own staff session", async (role,state,button,next) => {
  const ticket = {id:9,orderNumber:"KD-20",tableNumber:4,station:"BEVERAGE",dish:"Lemonade",
    quantity:1,extras:[],spice:"",state,shared:false};
  const fetcher = vi.fn(async () => ({ok:true,json:async()=>({tickets:[ticket],chefs:[]})}));
  vi.stubGlobal("fetch",fetcher);
  const ui = render(<StationBoard role={role} credential="session" />);
  fireEvent.click(await ui.findByRole("button",{name:button}));
  await waitFor(()=>expect(fetcher).toHaveBeenCalledWith(expect.stringContaining(
    "/api/"+role+"/station-tasks/KD-20/9"),expect.objectContaining({
      method:"PATCH",headers:expect.objectContaining({Authorization:"Bearer session"}),
      body:JSON.stringify({state:next})
    })));
});
