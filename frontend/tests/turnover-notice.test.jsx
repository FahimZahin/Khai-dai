// @vitest-environment jsdom
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import Notice from "../src/TurnoverNotice";
afterEach(cleanup);
it("uses Dhaka time and displays the warning only in the final 15 minutes", () => {
  const end = "2026-12-08T00:05:00";
  const time = Date.parse("2026-12-07T18:05:00Z");
  const ui = render(<Notice end={end} now={time - 900001} />);
  expect(ui.container.textContent).toBe("");
  ui.rerender(<Notice end={end} now={time - 900000} />);
  expect(ui.container.textContent).toBe("Scheduled end in 15 min");
  ui.rerender(<Notice end={end} now={time} />);
  expect(ui.container.textContent).toBe("Scheduled end now");
  ui.rerender(<Notice end={new Date(time).toISOString()} now={time + 120000} />);
  expect(ui.container.textContent).toBe("Past scheduled end by 2 min");
  ui.rerender(<Notice end="" now={time} />);
  expect(ui.container.textContent).toBe("");
});
