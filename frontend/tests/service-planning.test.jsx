import { expect, it } from "vitest";
import { planService } from "../src/servicePlanning";

const data = {
  today: "2026-12-11",
  dishes: [
    { id: 1, name: "Rice", price: 200 },
    { id: 2, name: "Drink", price: 100 },
  ],
  stock: [
    {
      id: 7,
      name: "Rice",
      unit: "kg",
      active: true,
      cost: 100,
      onHand: 1,
      reorder: 2,
      incoming: 3,
      committed: 5,
    },
  ],
  portions: [{ food: 1, ingredient: 7, quantity: 0.5 }],
  sales: Array.from({ length: 21 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 10, 20 + i)).toISOString().slice(0, 10),
    food: 1,
    quantity: 2,
  })),
};
it("nets incoming stock and avoids double counting open tickets in predicted demand", () => {
  const plan = planService(data);
  expect(plan.dishes[0]).toMatchObject({
    servings: 14,
    error: 0,
    cost: 50,
    margin: 150,
  });
  expect(plan.stock[0]).toMatchObject({ predicted: 7, buy: 5 });
  expect(plan.dishes[1].margin).toBeNull();
});
it("still covers committed orders when there are too few days for a forecast", () => {
  const plan = planService({
    ...data,
    sales: [],
    stock: [{ ...data.stock[0], cost: null }],
  });
  expect(plan.dishes[0]).toMatchObject({
    servings: null,
    cost: null,
    margin: null,
  });
  expect(plan.stock[0].buy).toBe(3);
});
