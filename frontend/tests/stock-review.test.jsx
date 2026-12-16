// @vitest-environment jsdom

import React from "react";

import {
  render,
  fireEvent,
  cleanup,
} from "@testing-library/react";

import {
  it,
  expect,
  vi,
  afterEach,
} from "vitest";

import StockReview from "../src/StockReview";

afterEach(cleanup);

it(
  "finds missing recipes, opens the correct dish and recalculates after restock",
  () => {

    const pick = vi.fn();

    const foods = [
      {
        id: 1001,
        name: "Wrap",
      },
      {
        id: 2,
        name: "Soup",
      },
    ];

    const view = stock => (

      <StockReview
        foods={foods}
        pick={pick}
        lines={[
          {
            foodId: 2,
            ingredientName: "Salt",
            ingredientActive: true,
            currentStock: stock,
            quantityPerServing: "0.125",
          },
        ]}
      />

    );

    const ui = render(view("0.124"));

    ui.getByText("Missing recipe");

    ui.getByText("Cannot make one serving");

    fireEvent.click(
      ui.getAllByText("Open recipe")[0]
    );

    expect(pick).toHaveBeenCalledWith(1001);

    ui.rerender(view("0.250"));

    expect(
      ui.queryByText("Soup")
    ).toBeNull();

    fireEvent.click(
      ui.getByText("Show all dishes")
    );

    ui.getByText("2 servings");

  }
);
