// @vitest-environment jsdom

import React from "react";

import {
  it,
  expect,
  afterEach
} from "vitest";

import {
  render,
  cleanup
} from "@testing-library/react";

import {
  KitchenAlert,
  GuestTime
} from "../src/KitchenDelay";

afterEach(cleanup);

it("escalates at five minutes and clears on ready",()=>{

  const line={
    id:1,
    dish:"Rice",
    orderNumber:"KD-A",
    state:"COOKING",
    minutes:1,
    started:new Date(0).toISOString()
  };

  const ui=render(
    <KitchenAlert
      tickets={[line]}
      now={359999}
    />
  );

  expect(
    ui.queryByRole("alert")
  ).toBeNull();

  ui.rerender(
    <KitchenAlert
      tickets={[line]}
      now={360000}
    />
  );

  expect(
    ui.getByText(/5 min late/)
  ).toBeTruthy();

  ui.rerender(
    <KitchenAlert
      tickets={[{
        ...line,
        state:"READY"
      }]}
      now={370000}
    />
  );

  expect(
    ui.queryByRole("alert")
  ).toBeNull();
});

it("avoids false promises for queued and overdue meals",()=>{

  const item={
    kitchenState:"COOKING",
    cookStarted:new Date().toISOString(),
    preparationTimeMinutes:8
  };

  const ui=render(
    <GuestTime
      status="PREPARING"
      items={[item]}
    />
  );

  expect(
    ui.getByText(/8 min/)
  ).toBeTruthy();

  ui.rerender(
    <GuestTime
      status="PREPARING"
      items={[
        item,
        {kitchenState:"QUEUED"}
      ]}
    />
  );

  expect(
    ui.getByText(/Waiting/)
  ).toBeTruthy();

  ui.rerender(
    <GuestTime
      status="PREPARING"
      items={[{
        ...item,
        cookStarted:new Date(0).toISOString()
      }]}
    />
  );

  expect(
    ui.getByText(/longer/)
  ).toBeTruthy();

  ui.rerender(
    <GuestTime
      status="READY"
      items={[item]}
    />
  );

  expect(
    ui.queryByRole("status")
  ).toBeNull();
});
