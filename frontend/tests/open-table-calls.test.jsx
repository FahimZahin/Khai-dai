// @vitest-environment jsdom
import React from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import Requests from "../src/CustomerWaiterRequests";

vi.mock("../src/menuTable", () => ({tableToken:"receipt:test"}));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("restores a pending water call without blocking a different request", async () => {
  const fetcher = vi.fn(async () => ({ok:true,json:async () => [
    {requestType:"REQUEST_WATER",assigned:true}
  ]}));
  vi.stubGlobal("fetch",fetcher);
  const ui = render(<Requests/>);
  await ui.findByText("Waiter assigned", {exact:false});
  expect(ui.getByRole("button",{name:/Request water/}).disabled).toBe(true);
  expect(ui.getByRole("button",{name:/Request bill/}).disabled).toBe(false);
  expect(fetcher.mock.calls[0][1].headers["X-Table-Token"]).toBe("receipt:test");
});
