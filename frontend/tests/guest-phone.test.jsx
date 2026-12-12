// @vitest-environment jsdom

import React from "react";
import {
  render,
  fireEvent,
  waitFor
} from "@testing-library/react";

import {
  it,
  expect,
  vi
} from "vitest";

import Reservations from "../src/ManagerReservations";

vi.mock("../src/TableCapacity", () => ({
  default: () => null
}));

it("filters cards and totals by exact normalized booking phone and clears", async () => {

  const rows = [
    "01700000001",
    "+880 1700-000001",
    "01700000002"
  ].map((customerPhone,i) => ({
    id: i+1,
    customerPhone,
    customerName: "Visitor "+i,
    status: "CONFIRMED",
    tableNumber: i+1,
    partySize: 2,
    durationMinutes: 60,
    reservationStart: "2026-12-10T18:00:00",
    reservationEnd: "2026-12-10T19:00:00"
  }));

  vi.stubGlobal("fetch",vi.fn(async url => ({
    ok: true,
    json: async () => rows,

    text: async () => String(url).endsWith("/guest")
      ? JSON.stringify({
          rule: [],
          unused: [],
          history: []
        })
      : "[]"
  })));

  try {

    const ui = render(
      <Reservations adminKey="test"/>
    );

    await ui.findByText("Visitor 2");

    const find = ui.getByText("Find guest");

    await waitFor(() =>
      expect(find.disabled).toBe(false)
    );

    const input = ui.getByLabelText("Booking phone");

    fireEvent.change(input,{
      target:{value:"01700000001"}
    });

    fireEvent.click(find);

    const total = () =>
      ui.getByText("Total reservations")
        .nextElementSibling.textContent;

    expect(total()).toBe("2");

    expect(
      ui.queryByText("Visitor 2")
    ).toBeNull();

    expect(
      ui.getByText("Visitor 1")
    ).toBeTruthy();

    await waitFor(() =>
      expect(find.disabled).toBe(false)
    );

    fireEvent.change(input,{
      target:{value:"01700000009"}
    });

    fireEvent.click(find);

    expect(total()).toBe("0");

    await waitFor(() =>
      expect(find.disabled).toBe(false)
    );

    fireEvent.click(
      ui.getByText("Clear guest")
    );

    expect(total()).toBe("3");

  } finally {
    vi.unstubAllGlobals();
  }
});