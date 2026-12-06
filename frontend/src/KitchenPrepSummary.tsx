type PrepTicket = {
  status: string;
  items: { foodId: number; foodName: string; quantity: number }[];
};

export default function KitchenPrepSummary({ orders }: { orders: PrepTicket[] }) {
  const dishes = new Map<number, { name: string; waiting: number; preparing: number }>();

  for (const order of orders) {
    if (order.status !== "ACCEPTED" && order.status !== "PREPARING") continue;

    for (const item of order.items) {
      const dish = dishes.get(item.foodId) ?? { name: item.foodName, waiting: 0, preparing: 0 };
      if (order.status === "ACCEPTED") dish.waiting += item.quantity;
      else dish.preparing += item.quantity;
      dishes.set(item.foodId, dish);
    }
  }

  return (
    <details className="kds-prep-summary">
      <summary>Kitchen prep totals</summary>
      {dishes.size === 0 ? <p>No dishes waiting or in preparation.</p> : (
        <table aria-label="Servings across all active kitchen tickets">
          <thead>
            <tr><th scope="col">Dish</th><th scope="col">Waiting</th><th scope="col">Preparing</th></tr>
          </thead>
          <tbody>
            {Array.from(dishes.entries()).sort((a, b) => a[1].name.localeCompare(b[1].name)).map(([id, dish]) => (
              <tr key={id}><th scope="row">{dish.name}</th><td>{dish.waiting}</td><td>{dish.preparing}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  );
}
