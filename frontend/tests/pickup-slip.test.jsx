// @vitest-environment jsdom
import {waitFor} from "@testing-library/react";
import React from "react";
import {
  render,
  cleanup
} from "@testing-library/react";

import {
  it,
  expect,
  vi,
  afterEach
} from "vitest";

import OrderTracking from "../src/OrderTracking";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it.each(["READY","SERVED"])(
  "protects the pickup slip for %s",
  async status => {

    sessionStorage.setItem(
      "pickup.KD-test",
      "123ABC456D"
    );

    vi.stubGlobal("fetch",async () => ({
      ok: true,
      json: async () => ({
        orderNumber: "KD-test",
        tableNumber: null,
        status,
        items: [],
        totalAmount: 200,
        createdAt: new Date().toISOString(),
        totalPreparationWorkMinutes: 5
      })
    }));

    const ui = render(
      <OrderTracking orderNumber="KD-test" />
    );

    await ui.findByText(
      status === "READY"
        ? "Print pickup slip"
        : "Print receipt"
    );

    expect(
      !!ui.queryByText("123ABC456D")
    ).toBe(status === "READY");

    if (status === "SERVED") {
      await waitFor(() =>
        expect(
          sessionStorage.getItem("pickup.KD-test")
        ).toBeNull()
      );
    }

    expect(!!sessionStorage.getItem("pickup.KD-test")
    ).toBe(status === "READY");
  }
);
