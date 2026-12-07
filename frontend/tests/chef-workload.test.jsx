// @vitest-environment jsdom
import React from "react";
import { render, cleanup } from "@testing-library/react";
import { it, expect, afterEach } from "vitest";
import ChefWorkload from "../src/ChefWorkload";
afterEach(cleanup);
const chef = (id, name, count) => ({ id, name, role: "CHEF", active: true, activeOrderCount: count });
it("ranks active chefs, excludes waiters and inactive chefs, and preserves ties", () => {
  const staff = [chef(1,"Mira",3), chef(2,"Rafi",1), chef(3,"Anu",1),
    {...chef(4,"Hidden",0),active:false}, {...chef(5,"Waiter",0),role:"WAITER"}];
  const ui = render(<ChefWorkload staff={staff} />);
  expect(ui.getAllByRole("listitem").map(el => el.querySelector("strong").textContent))
    .toEqual(["Anu","Rafi","Mira"]);
  expect(ui.getByText(/Lightest assigned workload/).textContent).toContain("Anu, Rafi");
});
it("updates from an empty roster to a balanced team", () => {
  const ui = render(<ChefWorkload staff={[]} />);
  expect(ui.getByText("No active chefs.")).toBeTruthy();
  ui.rerender(<ChefWorkload staff={[chef(1,"Mira",0),chef(2,"Rafi",0)]} />);
  expect(ui.getByText(/same assigned workload/)).toBeTruthy();
});
