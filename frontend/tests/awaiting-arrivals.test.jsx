// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Reservations from "../src/ManagerReservations";
import { restaurantDate } from "../src/reservationDates";
vi.mock("../src/TableCapacity", () => ({default: () => null}));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("shows today's unarrived confirmed guests in arrival order", async () => {
  const day = restaurantDate();
  const row = (id, date, hour, status = "CONFIRMED", checkedInAt = null) => ({
    id, status, checkedInAt, customerName: "Guest " + id, customerPhone: "", tableNumber: id,
    createdAt: date + "T08:00:00", reservationStart: date + "T" + hour + ":00:00",
    reservationEnd: date + "T21:00:00", partySize: 2, durationMinutes: 60,
  });
  const rows = [row(1,day,"19"),row(2,day,"12"),row(3,day,"16","CONFIRMED",day+"T16:00:00"),
    row(4,day,"13","PENDING"),row(5,"2000-01-01","15")];
  vi.stubGlobal("fetch", vi.fn(async () => ({ok:true,json:async () => rows})));
  const ui = render(<Reservations adminKey="test" />);
  await ui.findByText("Guest 1");
  fireEvent.click(ui.getByRole("button",{name:"Awaiting arrival"}));
  expect(ui.getByRole("button",{name:"Today"}).getAttribute("aria-pressed")).toBe("true");
  expect(ui.getAllByText(/^Guest \d$/).map(el => el.textContent)).toEqual(["Guest 2","Guest 1"]);
});
