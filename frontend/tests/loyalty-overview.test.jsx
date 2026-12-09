// @vitest-environment jsdom
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import Overview from "../src/LoyaltyOverview";
afterEach(cleanup);
it("moves the same guest out of the milestone list on the fifth attended booking", () => {
  const bookings = [1,2,3,4].map(id => ({id,customerName:"Mira",customerPhone:"01700000042",status:"COMPLETED"}));
  const ui = render(<Overview bookings={[...bookings,bookings[0]]}/>);
  expect(ui.getByText(/Mira.*0042/)).toBeTruthy();
  ui.rerender(<Overview bookings={[...bookings,{...bookings[0],id:5,customerPhone:"+8801700000042",
    status:"CONFIRMED",checkedInAt:"2026-12-09T12:00:00Z"}]}/>);
  expect(ui.queryByText(/Mira.*0042/)).toBeNull();
  expect(ui.getByText("Regular (5+ visits)").parentElement.textContent).toBe("Regular (5+ visits)1");
});
