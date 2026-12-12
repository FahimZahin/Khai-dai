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
  cleanup,
  fireEvent
} from "@testing-library/react";

import CounterSale from "../src/CounterSale";
import {pickupQueue} from "../src/pickupQueue";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("requires phone before sending the counter order",async () => {

  const data = [
    [
      {
        id:1,
        name:"Rice",
        price:320,
        available:true,
        defaultSpice:"Medium",
        spiceOptions:["Medium"],
        addons:[]
      }
    ],
    20,
    {
      orderNumber:"KD-1",
      pickupCode:"ABCD123456",
      totalAmount:340
    }
  ];

  const fetcher = vi.fn(async () => {
    const value = data.shift();

    return {
      ok:true,
      json:async () => value
    };
  });

  vi.stubGlobal("fetch",fetcher);

  const ui = render(
    <CounterSale
      api=""
      token="key"
      refresh={async () => {}}
    />
  );

  fireEvent.click(
    ui.getByText(/New counter/)
  );

  fireEvent.click(
    await ui.findByText(/Rice/)
  );

  const send = ui.getByText(/Confirm and send/);

  expect(send.disabled).toBe(true);

  fireEvent.change(
    ui.getByRole(
      "textbox",
      {name:/Customer phone/}
    ),
    {
      target:{
        value:"01700-000000"
      }
    }
  );

  fireEvent.click(send);

  expect(
    await ui.findByText("ABCD123456")
  ).toBeTruthy();

  expect(
    JSON.parse(fetcher.mock.calls[2][1].body)
  ).toMatchObject({
    phone:"01700000000",
    total:340
  });
});

it("uses exact mobile matches",() => {

  const order = {
    orderNumber:"KD-X",
    tableNumber:null,
    status:"READY",
    parcelPhone:"+8801700000000"
  };

  expect(
    pickupQueue(
      [
        order,
        {
          ...order,
          parcelPhone:"01700000001"
        }
      ],
      "01700000000"
    )
  ).toEqual([order]);
});
