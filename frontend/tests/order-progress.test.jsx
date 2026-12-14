// @vitest-environment jsdom

import React from "react";
import {it,expect} from "vitest";
import {render,fireEvent} from "@testing-library/react";
import OrderProgress from "../src/OrderProgress";

it("groups servings, handles delays, filters and follows refresh",()=>{

  const a={
    id:1,
    orderNumber:"KD-A",
    tableNumber:2,
    dish:"Fries",
    station:"HOT",
    quantity:2,
    state:"READY"
  };

  const b={
    ...a,
    id:2,
    quantity:1,
    state:"QUEUED"
  };

  const c={
    ...a,
    id:3,
    tableNumber:null,
    orderNumber:"KD-B"
  };

  const show=t=>(
    <OrderProgress
      tickets={[a,t,c]}
      now={600000}
    />
  );

  const ui=render(show(b));

  expect(
    ui.getByText("2/3 prepared")
  ).toBeTruthy();

  expect(
    ui.getByText("1 waiting to start")
  ).toBeTruthy();

  const cooking={
    ...b,
    state:"COOKING",
    started:new Date(0).toISOString(),
    minutes:12
  };

  ui.rerender(show(cooking));

  expect(
    ui.getByText(/Final target 06:12/)
  ).toBeTruthy();

  ui.rerender(show({
    ...cooking,
    minutes:8
  }));

  expect(
    ui.getByText("2 min overdue")
  ).toBeTruthy();

  fireEvent.change(
    ui.getByLabelText("Order progress filter"),
    {target:{value:"late"}}
  );

  expect(
    ui.queryByText("KD-B")
  ).toBeNull();

  ui.rerender(show({
    ...b,
    state:"READY"
  }));

  expect(
    ui.getByText("No matching orders.")
  ).toBeTruthy();
});
