import { forecast } from "./SalesForecast";

export type Plan = {
  today: string;
  dishes: { id: number; name: string; price: number }[];
  stock: {
    id: number;
    name: string;
    unit: string;
    active: boolean;
    onHand: number;
    reorder: number;
    incoming: number;
    cost: number | null;
    committed: number;
  }[];
  portions: { food: number; ingredient: number; quantity: number }[];
  sales: { date: string; food: number; quantity: number }[];
};

export function planService(data: Plan) {
  const demand = new Map<number, number>();
  const inventory = new Map(data.stock.map((s) => [s.id, s]));
  const dates = Array.from({ length: 35 }, (_, i) =>
    new Date(Date.parse(data.today + "T00:00:00Z") - (35 - i) * 86400000)
      .toISOString()
      .slice(0, 10),
  );
  const first = data.sales.reduce(
    (min, r) => (r.date < min ? r.date : min),
    data.today,
  );
  const dishes = data.dishes.map((d) => {
    const daily = new Map<string, number>();
    for (const sale of data.sales)
      if (sale.food === d.id)
        daily.set(sale.date, (daily.get(sale.date) ?? 0) + sale.quantity);
    const model = forecast(
      dates
        .filter((date) => date >= first)
        .map((date) => ({ date, revenue: daily.get(date) ?? 0 })),
      data.today,
    );
    const servings = model
      ? Math.round(model.week.reduce((sum, r) => sum + r.value, 0))
      : null;
    const recipe = data.portions.filter((p) => p.food === d.id);
    let cost = 0;
    let known = recipe.length > 0;
    for (const p of recipe) {
      const stock = inventory.get(p.ingredient);
      if (stock?.cost == null) known = false;
      else cost += stock.cost * p.quantity;
      demand.set(
        p.ingredient,
        (demand.get(p.ingredient) ?? 0) + (servings ?? 0) * p.quantity,
      );
    }
    return {
      ...d,
      servings,
      error: model?.error ?? null,
      cost: known ? cost : null,
      margin: known ? d.price - cost : null,
    };
  });
  const stock = data.stock.map((s) => {
    const predicted = demand.get(s.id) ?? 0;
    // Today's open tickets may contribute to this week's forecast.
    const target = Math.max(s.committed, predicted) + s.reorder;
    return {
      ...s,
      predicted,
      buy: Math.max(
        0,
        Math.ceil((target - s.onHand - s.incoming) * 1000 - 1e-8) / 1000,
      ),
    };
  });
  return { dishes, stock };
}
