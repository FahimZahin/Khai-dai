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


it("combines exact table, service and stage filters and restores them after focus",async () => {

  const a = {
    id:1,
    orderNumber:"KD-A",
    tableNumber:2,
    station:"HOT_KITCHEN",
    dish:"Rice",
    quantity:2,
    extras:[],
    spice:"Mild",
    state:"QUEUED"
  };

  const tickets = [
    a,

    {
      ...a,
      id:2,
      dish:"Soup",
      state:"COOKING"
    },

    {
      ...a,
      id:3,
      orderNumber:"KD-B",
      tableNumber:20,
      dish:"Chips"
    },

    {
      ...a,
      id:4,
      orderNumber:"KD-C",
      tableNumber:null,
      dish:"Juice"
    }
  ];

  vi.stubGlobal("fetch",async () => ({
    ok:true,

    json:async () => ({
      tickets,
      chefs:[]
    })
  }));

  const ui = render(
    <StationBoard
      role="chef"
      credential="test"
    />
  );

  await ui.findByText("KD-B");

  const set = (label,value) =>
    fireEvent.change(
      ui.getByLabelText(label),
      {target:{value}}
    );

  set("Search tickets","Table 2");

  expect(
    ui.queryByText("KD-B")
  ).toBeNull();

  fireEvent.click(
    ui.getByText("queued (1)")
  );

  fireEvent.click(
    ui.getByText("Focus order")
  );

  expect(
    ui.getAllByText("KD-A")
  ).toHaveLength(2);

  fireEvent.click(
    ui.getByText("Back to queue")
  );

  expect(
    ui.getAllByText("KD-A")
  ).toHaveLength(1);

  fireEvent.click(
    ui.getByText("Reset")
  );

  set("Service type","pickup");

  expect(
    ui.getByText("KD-C")
  ).toBeTruthy();

  expect(
    ui.queryByText("KD-A")
  ).toBeNull();
});
