import { Fragment, useState } from "react";

type Item = {
  foodId: number; foodName: string; quantity: number;
  spiceLevel?: string | null;
  selectedAddons?: { name: string }[] | null;
};
type Counts = { waiting: number; preparing: number };
type Variant = Counts & { label: string };
type Dish = Counts & { name: string; variants: Map<string, Variant> };

export default function KitchenPrepSummary({ orders }: {
  orders: { status: string; items: Item[] }[];
}) {
  const [expanded, setExpanded] = useState<number | null>(null);
  const dishes = new Map<number, Dish>();

  for (const order of orders) {
    if (order.status !== "ACCEPTED" && order.status !== "PREPARING") continue;
    const stage = order.status === "ACCEPTED" ? "waiting" : "preparing";

    for (const item of order.items) {
      const dish = dishes.get(item.foodId) ?? {
        name: item.foodName, waiting: 0, preparing: 0, variants: new Map<string, Variant>()
      };
      const spice = item.spiceLevel?.trim() || "Spice unspecified";
      const extras = (item.selectedAddons ?? []).map(a => a.name.trim()).filter(Boolean).sort();
      const key = JSON.stringify([spice, extras]);
      const variant = dish.variants.get(key) ?? {
        label: spice + " / " + (extras.join(", ") || "No add-ons"), waiting: 0, preparing: 0
      };

      variant[stage] += item.quantity;
      dish[stage] += item.quantity;
      dish.variants.set(key, variant);
      dishes.set(item.foodId, dish);
    }
  }

  return (
    <details className="kds-prep-summary">
      <summary>Kitchen prep totals</summary>
      {dishes.size === 0 ? <p>No dishes waiting or in preparation.</p> : (
        <table aria-label="Servings across all active kitchen tickets">
          <thead><tr><th scope="col">Dish</th><th scope="col">Waiting</th><th scope="col">Preparing</th></tr></thead>
          <tbody>{Array.from(dishes).sort((a,b) => a[1].name.localeCompare(b[1].name)).map(([id,dish]) => (
            <Fragment key={id}>
              <tr><th scope="row">
                <button type="button" className="kds-dish-toggle" aria-expanded={expanded === id}
                  onClick={() => setExpanded(expanded === id ? null : id)}>{dish.name}</button>
              </th><td>{dish.waiting}</td><td>{dish.preparing}</td></tr>
              {expanded === id && Array.from(dish.variants).sort((a,b) => a[1].label.localeCompare(b[1].label)).map(([key,v]) => (
                <tr key={key} className="kds-variant">
                  <th scope="row">{v.label}</th><td>{v.waiting}</td><td>{v.preparing}</td>
                </tr>
              ))}
            </Fragment>
          ))}</tbody>
        </table>
      )}
    </details>
  );
}
