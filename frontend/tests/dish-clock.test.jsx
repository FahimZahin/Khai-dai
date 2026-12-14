// @vitest-environment jsdom

import React from "react";
import { it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { DishClock, due } from "../src/DishClock";

afterEach(cleanup);

const t = {
  state: "COOKING",
  minutes: 10,
  started: "2026-12-14T10:00:00Z"
};

it("uses saved start after reload and crosses both thresholds", () => {
  const at = n => (
    <DishClock
      ticket={t}
      now={Date.parse(t.started) + n * 1000}
    />
  );

  const ui = render(at(60));

  expect(ui.getByText("9:00")).toBeTruthy();

  ui.rerender(at(480));

  expect(ui.getByText("Due soon")).toBeTruthy();

  ui.rerender(at(665));

  expect(ui.getByText("Overdue")).toBeTruthy();
  expect(ui.getByText("1:05")).toBeTruthy();
});

it("ignores completed and untimed dishes", () => {
  expect(due({...t,state:"READY"})).toBe(Infinity);
  expect(due({...t,started:null})).toBe(Infinity);
});
