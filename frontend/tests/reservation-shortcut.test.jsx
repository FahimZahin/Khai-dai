// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Reservations from "../src/ManagerReservations";
vi.mock("../src/TableCapacity", () => ({default: () => null}));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("opens pending bookings and lets the manager switch back to all", async () => {
  const rows = ["PENDING","CONFIRMED"].map((status, i) => ({
    id: i + 1, status, customerName: "Guest " + i, customerPhone: "", tableNumber: 2,
    createdAt: "2026-12-01T12:00:00Z", reservationStart: "2026-12-10T18:00:00",
    reservationEnd: "2026-12-10T19:00:00", partySize: 2, durationMinutes: 60,
  }));
  vi.stubGlobal("fetch", vi.fn(async () => ({ok: true, json: async () => rows})));
  const ui = render(<Reservations adminKey="test" initialFilter="PENDING" />);
  await ui.findByText("Guest 0");
  expect(ui.queryByText("Guest 1")).toBeNull();
  fireEvent.click(ui.getByRole("button", {name: "All", exact: true}));
  expect(ui.getByText("Guest 1")).toBeTruthy();
});
