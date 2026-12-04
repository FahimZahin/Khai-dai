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