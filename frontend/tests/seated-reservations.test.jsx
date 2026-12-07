// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Reservations from "../src/ManagerReservations";
vi.mock("../src/TableCapacity", () => ({default: () => null}));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("shows open check-ins by table and updates guest totals when searching", async () => {
  const row = (id, tableNumber, status, checkedInAt) => ({
    id, tableNumber, status, checkedInAt, customerName: "Party " + id,
    customerPhone: "", partySize: id, durationMinutes: 60,
    reservationStart: "2026-12-01T18:00:00", reservationEnd: "2026-12-01T19:00:00",
    createdAt: "2026-12-01T12:00:00Z"
  });
  const at = "2026-12-01T12:02:00Z";
  const rows = [row(1,5,"CONFIRMED",at),row(2,2,"CONFIRMED",at),
    row(3,1,"COMPLETED",at),row(4,3,"CONFIRMED",null)];
  vi.stubGlobal("fetch", vi.fn(async () => ({ok:true,json:async () => rows})));
  const ui = render(<Reservations adminKey="test" />);
  await ui.findByText("Party 1");
  fireEvent.click(ui.getByRole("button",{name:"Today"}));
  fireEvent.click(ui.getByRole("button",{name:"Seated"}));
  expect(ui.getAllByText(/^Party \d$/).map(n => n.textContent)).toEqual(["Party 2","Party 1"]);
  expect(ui.getByText(/Matching tables/).textContent).toBe("Matching tables: 2 · Guests: 3");
  fireEvent.change(ui.getByRole("searchbox"),{target:{value:"Party 2"}});
  expect(ui.getByText(/Matching tables/).textContent).toBe("Matching tables: 1 · Guests: 2");
});
