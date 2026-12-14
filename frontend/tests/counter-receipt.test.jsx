// @vitest-environment jsdom

import React from "react";

import {
  it,
  expect,
  vi,
  afterEach
} from "vitest";

import {
  render,
  cleanup
} from "@testing-library/react";

import CounterReceipt from "../src/CounterReceipt";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("prints the server total and distinguishes READY from elapsed time",async () => {

  const ticket = {
    orderNumber:"KD-1",
    createdAt:"2026-01-01T12:00:00Z",
    pickupAt:"2026-01-01T12:25:00Z",
    totalPreparationWorkMinutes:20,
    status:"READY",
    foodSubtotal:640,
    packingFee:20,
    totalAmount:660,

    items:[
      {
        foodName:"Rice",
        quantity:2,
        lineTotal:640,
        selectedAddons:[]
      }
    ]
  };

  vi.stubGlobal(
    "fetch",
    async () => ({
      ok:true,
      json:async () => ticket
    })
  );

  const ui = render(
    <CounterReceipt
      api=""
      slip={{
        orderNumber:"KD-1",
        pickupCode:"ABC"
      }}
      error=""
      done={() => {}}
    />
  );

  await ui.findByText("Ready for pickup");

  for (const text of [
    "25 min",
    "2 x Rice",
    "BDT 20.00",
    "BDT 660.00"
  ]) {
    expect(
      ui.getByText(text)
    ).toBeTruthy();
  }

  expect(
    ui.getAllByText("BDT 640.00")
  ).toHaveLength(2);

  expect(
    ui.queryByText(/Give this code to the customer/)
  ).toBeNull();

});
