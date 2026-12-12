// @vitest-environment jsdom
import React from "react";
import { cleanup, render, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Rewards } from "../src/ManagerRecords";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("configures a reward, looks up attendance, redeems once and shows history", async () => {
  let rule = [];
  let spent = false;
  const fetcher = vi.fn(async (url, options) => {
    expect(url.origin).toBe(window.location.origin);
    const body = options.body ? JSON.parse(options.body) : null;
    expect(options.headers["X-Admin-Key"]).toBe("manager");
    if (url.pathname.endsWith("/reward-rule") && body) {
      rule = [{ id: 7, reward_name: body.reward, visits: body.visits }];
    }
    if (url.pathname.endsWith("/redeem")) {
      expect(body).toEqual({ phone: "01712345678", ruleId: 7, firstVisit: 12 });
      spent = true;
    }
    const account = {
      rule,
      unused: spent ? [] : [12, 13],
      history: spent
        ? [
            {
              reward_name: "Dessert",
              visits: 2,
              redeemed_at: "2026-12-10T10:00:00Z",
            },
          ]
        : [],
    };
    return {
      ok: true,
      text: async () =>
        JSON.stringify(url.pathname.endsWith("/guest") ? account : rule),
    };
  });
  vi.stubGlobal("fetch", fetcher);
  const ui = render(<Rewards adminKey="manager" />);
  const save = ui.getByText("Save rule");
  await waitFor(() => expect(save.disabled).toBe(false));
  fireEvent.change(ui.getByLabelText("Reward"), {
    target: { value: "Dessert" },
  });
  fireEvent.change(ui.getByLabelText("Visits required"), {
    target: { value: "2" },
  });
  fireEvent.click(save);
  await ui.findByText("Reward rule saved.");
  fireEvent.change(ui.getByLabelText("Booking phone"), {
    target: { value: "01712345678" },
  });
  fireEvent.click(ui.getByText("Find guest"));
  fireEvent.click(await ui.findByText("Redeem Dessert"));
  await ui.findByText("0 unspent attended visits");
  expect(ui.queryByText("Redeem Dessert")).toBeNull();
  expect(ui.getByText(/Dessert · 2 visits ·/)).toBeTruthy();
});
