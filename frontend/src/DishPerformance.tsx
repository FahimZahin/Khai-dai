import { dishMix } from "./dishMix";
import { useState } from "react";
import { salesLeaders, rankDishes, type DishSort, type SoldDish } from "./dishMetrics";
import "./DishPerformance.css";

const money = new Intl.NumberFormat("en-BD", {
  minimumFractionDigits: 2, maximumFractionDigits: 2
});
const taka = (value: number) => `৳${money.format(value)}`;

export default function DishPerformance({items}: {items: SoldDish[]}) {
  const [sort, setSort] = useState<DishSort>("sales");
  const mix = dishMix(items);
  const leaders = salesLeaders(items);
  const rows = rankDishes(items, sort);

  return <section className="analytics-panel dish-performance" aria-labelledby="dish-performance-title">
    <header className="dish-performance-heading">
      <div>
        <h2 id="dish-performance-title">Dish performance</h2>
        <p>Food-line sales from paid orders, including add-ons, before reservation credits.</p>
      </div>
      {rows.length > 0 && <label>
        Rank by
        <select value={sort} onChange={e => setSort(e.target.value as DishSort)}>
          <option value="sales">Item sales</option>
          <option value="quantitySold">Units sold</option>
          <option value="average">Average per serving</option>
        </select>
      </label>}
    </header>

    {mix && <details className="analytics-note">
      <summary>Compare dish volume and spend per serving</summary>
      <p>Higher volume starts at {mix.median} servings (median per reported dish).
        Higher spend starts at the overall average of {taka(mix.average)} per serving, including add-ons.</p>
      <dl>{mix.groups.map(g => <div key={g.label}><dt><strong>{g.label}</strong></dt>
        <dd>{g.names.join(", ") || "No dishes"}</dd></div>)}</dl>
    </details>}
    {leaders && <div className="analytics-note">
      <strong>Sales concentration</strong>
      <p>{leaders.names.join(", ")} accounted for {leaders.share.toFixed(1)}% of reported dish sales.
        Includes all dishes tied at the 80% cutoff.</p>
    </div>}

    {rows.length === 0 ? <p className="analytics-empty">No paid food orders in this period.</p> :
      <div className="dish-performance-scroll" tabIndex={0} role="region" aria-label="Ranked dish sales">
        <table>
          <thead><tr>
            <th scope="col">Dish</th>
            <th scope="col" aria-sort={sort === "quantitySold" ? "descending" : undefined}>Units sold</th>
            <th scope="col" aria-sort={sort === "sales" ? "descending" : undefined}>Item sales</th>
            <th scope="col" aria-sort={sort === "average" ? "descending" : undefined}>Avg. / serving</th>
            <th scope="col">Sales share</th>
          </tr></thead>
          <tbody>{rows.map(dish => <tr key={dish.foodId}>
            <th scope="row">{dish.foodName}</th>
            <td>{dish.quantitySold}</td>
            <td>{taka(dish.sales)}</td>
            <td>{taka(dish.average)}</td>
            <td>
              <span>{dish.share.toFixed(1)}%</span>
              <span className="dish-share-track" aria-hidden="true">
                <span style={{width: `${dish.share}%`}} />
              </span>
            </td>
          </tr>)}</tbody>
        </table>
      </div>}
  </section>;
}