export type SoldDish = {
  foodId: number;
  foodName: string;
  quantitySold: number;
  sales: number | string;
};

export type DishSort = "sales" | "quantitySold" | "average";

export function rankDishes(items: SoldDish[], sort: DishSort) {
  const totalSales = items.reduce((sum, item) => sum + Number(item.sales), 0);
  return items.map(item => {
    const sales = Number(item.sales);
    return {
      ...item,
      sales,
      average: item.quantitySold > 0 ? sales / item.quantitySold : 0,
      share: totalSales > 0 ? sales / totalSales * 100 : 0,
    };
  }).sort((a, b) =>
    b[sort] - a[sort] ||
    a.foodName.localeCompare(b.foodName) ||
    a.foodId - b.foodId
  );
}

export function salesLeaders(items: SoldDish[]) {
  const ranked = rankDishes(items, "sales").map(dish => ({
    name: dish.foodName, paisa: Math.round(dish.sales * 100),
  }));
  const total = ranked.reduce((sum, dish) => sum + dish.paisa, 0);
  if (total <= 0 || !Number.isSafeInteger(total) || ranked.some(d => d.paisa < 0)) return null;
  const target = total - Math.floor(total / 5);
  const names: string[] = [];
  let captured = 0;
  let previous = -1;
  for (const dish of ranked) {
    if (captured >= target && dish.paisa !== previous) break;
    captured += dish.paisa;
    previous = dish.paisa;
    names.push(dish.name);
  }
  return { names, share: captured / total * 100 };
}
