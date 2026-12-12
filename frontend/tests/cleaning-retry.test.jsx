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

import TableCleaning from "../src/TableCleaning";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows a failed admin request and recovers without a false zero", async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce({
      ok: false,
      status: 503
    })
    .mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          number: 3,
          job: "abc"
        }
      ]
    });

  vi.stubGlobal("fetch",fetcher);

  const ui = render(
    <TableCleaning
      role="admin"
      credential="test"
    />
  );

  expect(
    (await ui.findByRole("alert")).textContent
  ).toContain("HTTP 503");

  expect(
    ui.queryByText(/0 pending/)
  ).toBeNull();

  fireEvent.click(
    ui.getByText("Retry now")
  );

  expect(
    await ui.findByText("Table 3")
  ).toBeTruthy();

  expect(
    ui.queryByRole("alert")
  ).toBeNull();

  expect(
    fetcher.mock.calls[0][1].headers["X-Admin-Key"]
  ).toBe("test");
});
