// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Kitchen from "../src/KitchenDisplay";
import Waiter from "../src/WaiterPortal";

afterEach(() => {
  cleanup();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

function ticket(id, tableNumber, shared, status = "READY") {
  return {
    id, tableNumber, orderNumber: "KD-" + id, status, items: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    readySince: new Date(Date.now() - 300000).toISOString(),
    openToAllWaiters: shared
  };
}

function serve(getOrders) {
  vi.stubGlobal("fetch", vi.fn(async url => {
    const path = new URL(url).pathname;
    const body = path.endsWith("/auth/me") ? {role: "WAITER", name: "Rina"} :
      path.endsWith("/orders") ? getOrders() : [];
    return new Response(JSON.stringify(body));
  }));
}

test("kitchen overdue filter combines with exact table search and follows refresh", async () => {
  let orders = [
    ticket(1, 5, true), ticket(2, 50, true),
    ticket(3, 5, false), ticket(4, 5, true, "PREPARING")
  ];
  serve(() => orders);
  render(<Kitchen adminKey="test" />);
  await screen.findByText("KD-4");

  fireEvent.click(screen.getByRole("button", {name: /Show overdue deliveries/}));
  expect(screen.queryByText("KD-3")).toBeNull();
  expect(screen.queryByText("KD-4")).toBeNull();

  fireEvent.change(screen.getByRole("searchbox"), {target: {value: "Table 5"}});
  expect(screen.getByText("KD-1")).toBeTruthy();
  expect(screen.queryByText("KD-2")).toBeNull();

  orders = [ticket(1, 5, true, "SERVED"), ticket(3, 5, true)];
  fireEvent.click(screen.getByRole("button", {name: /Refresh/i}));
  await screen.findByText("KD-3");
  expect(screen.queryByText("KD-1")).toBeNull();
});

test("waiter respects server eligibility, repeats shared alerts, and clears served tickets", async () => {
  let orders = [ticket(1, 5, false)];
  serve(() => orders);
  sessionStorage.setItem("khaidai_waiter_token", "test");
  render(<Waiter />);

  await screen.findByText("Assigned to you", {exact: true});
  const serveButton = screen.getByRole("button", {name: /Mark as Served/i});
  const requests = screen.getByRole("heading", {name: /^Customer requests/i});
  expect(serveButton.compareDocumentPosition(requests) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(screen.getByRole("button", {name: "Dismiss notification"}));

  const refresh = () => fireEvent.click(screen.getByRole("button", {name: /↻ Refresh/i}));
  refresh();
  await screen.findByRole("button", {name: /↻ Refresh/i});
  expect(screen.queryByRole("button", {name: "Dismiss notification"})).toBeNull();

  orders = [ticket(1, 5, true)];
  refresh();
  await screen.findByText("Open to all waiters", {exact: true});
  fireEvent.click(screen.getByRole("button", {name: "Dismiss notification"}));

  refresh();
  await screen.findByText(/any waiter can deliver/);

  orders = [];
  refresh();
  await screen.findByText("All caught up!");
  expect(screen.queryByText(/any waiter can deliver/)).toBeNull();
});

test("prep totals count servings by stage and remove ready portions on refresh", async () => {
  const dish = quantity => ({
    foodId: 1, foodName: "Biryani", quantity, spiceLevel: "Medium", preparationTimeMinutes: 10
  });
  let orders = [
    {...ticket(1, 5, false, "ACCEPTED"), items: [dish(2), dish(1)]},
    {...ticket(2, 6, false, "PREPARING"), items: [dish(4)]},
    {...ticket(3, 7, false, "READY"), items: [dish(9)]}
  ];
  serve(() => orders);
  render(<Kitchen adminKey="test" />);
  fireEvent.click(screen.getByText("Kitchen prep totals"));
  expect(await screen.findByRole("row", {name: "Biryani 3 4"})).toBeTruthy();

  orders = orders.map(order => ({...order, status: "READY"}));
  fireEvent.click(screen.getByRole("button", {name: /Refresh/i}));
  await screen.findByText("No dishes waiting or in preparation.");
});


test("dish breakdown groups equivalent extras and updates stage counts", async () => {
  const item = (quantity, spiceLevel, names) => ({
    foodId: 1, foodName: "Burger", quantity, spiceLevel,
    selectedAddons: names.map(name => ({name, price: 10})), preparationTimeMinutes: 5
  });
  let orders = [
    {...ticket(1,5,false,"ACCEPTED"), items:[item(2,"Hot",["Cheese","Onion"]),item(1,"Hot",[])]},
    {...ticket(2,6,false,"PREPARING"), items:[item(3,"Hot",["Onion","Cheese"]),item(1,"Mild",[])]}
  ];
  serve(() => orders);
  render(<Kitchen adminKey="test" />);
  fireEvent.click(screen.getByText("Kitchen prep totals"));
  fireEvent.click(await screen.findByRole("button",{name:"Burger"}));

  for (const name of ["Hot / Cheese, Onion 2 3","Hot / No add-ons 1 0","Mild / No add-ons 0 1"]) {
    expect(screen.getByRole("row",{name})).toBeTruthy();
  }

  orders = [{...orders[0],status:"READY"},orders[1]];
  fireEvent.click(screen.getByRole("button",{name:/Refresh/i}));
  await screen.findByRole("row",{name:"Hot / Cheese, Onion 0 3"});
  expect(screen.queryByRole("row",{name:/Hot \/ No add-ons/})).toBeNull();

  fireEvent.click(screen.getByRole("button",{name:"Burger"}));
  expect(screen.queryByRole("row",{name:/Cheese, Onion/})).toBeNull();
});


test("completed requests show their fixed service duration", async () => {
  const request = {
    id: 1, tableNumber: 6, requestType: "REQUEST_WATER", status: "COMPLETED",
    createdAt: "2026-12-01T10:00:00Z", completedAt: "2026-12-01T10:04:00Z"
  };
  vi.stubGlobal("fetch", vi.fn(async url => {
    const path = new URL(url).pathname;
    const data = path.endsWith("/auth/me") ? {role: "WAITER", name: "Rina"} :
      path.endsWith("/requests/history") ? [request, {...request, id: 2, completedAt: null}] : [];
    return new Response(JSON.stringify(data));
  }));

  sessionStorage.setItem("khaidai_waiter_token", "test");
  render(<Waiter />);
  const toggle = await screen.findByText("Completed customer requests (2)");
  expect(toggle.closest("details").open).toBe(false);
  fireEvent.click(toggle);
  expect(toggle.closest("details").open).toBe(true);
  expect(screen.getByText("Completed in 4 min")).toBeTruthy();
  expect(screen.getByText("Duration unavailable")).toBeTruthy();
});
