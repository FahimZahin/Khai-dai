import { useState } from "react";
type Row = { ingredientName:string; currentStock:number|string; quantityPerServing:number|string; ingredientActive:boolean };

export function thousandths(value:number|string) {
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(String(value).trim());
  return match ? BigInt(match[1] + (match[2] ?? "").padEnd(3,"0")) : null;
}

export function capacity(rows:Row[]) {
  if (!rows.length) return null;
  let limit:bigint|null = null;
  const names:string[] = [];
  for (const row of rows) {
    const stock = thousandths(row.currentStock);
    const portion = thousandths(row.quantityPerServing);
    if (stock === null || portion === null || portion === 0n) return null;
    const servings = row.ingredientActive ? stock / portion : 0n;
    if (limit === null || servings < limit) {
      limit = servings;
      names.length = 0;
    }
    if (servings === limit) names.push(row.ingredientName + (row.ingredientActive ? "" : " (inactive)"));
  }
  return {servings:limit!.toString(), names};
}

export function quantity(value:bigint) {
  const fraction = (value % 1000n).toString().padStart(3,"0").replace(/0+$/,"");
  return String(value / 1000n) + (fraction ? "." + fraction : "");
}

export default function RecipeCapacity({rows}:{rows:(Row & {ingredientId:number;unit:string})[]}) {
  const [target,setTarget] = useState("1");
  if (!rows.length) return null;
  const result = capacity(rows);
  return <aside className="recipe-panel" aria-label="Recipe capacity">
    <h4>Servings available from current stock</h4>
    {result ? <>
      <strong>{result.servings} whole {result.servings === "1" ? "serving" : "servings"}</strong>
      <p>Limiting ingredients: {result.names.join(", ")}</p>
      <small>Estimate for this dish alone. Other dishes can use the same stock.</small>
      <details>
        <summary>Plan ingredients for a batch</summary>
        <label>Target servings <input type="text" inputMode="numeric" value={target}
          onChange={event => setTarget(event.target.value)} /></label>
        {!/^[1-9]\d*$/.test(target) ? <p>Enter a positive whole number.</p> :
          <div className="recipe-table-wrapper"><table className="recipe-table">
            <thead><tr><th>Ingredient</th><th>Required</th><th>On hand</th><th>Shortage</th></tr></thead>
            <tbody>{rows.map(row => {
              const needed = thousandths(row.quantityPerServing)! * BigInt(target);
              const onHand = thousandths(row.currentStock)!;
              return <tr key={row.ingredientId}><th scope="row">{row.ingredientName}</th>
                <td>{quantity(needed)} {row.unit}</td><td>{quantity(onHand)} {row.unit}</td>
                <td>{quantity(needed > onHand ? needed - onHand : 0n)} {row.unit}
                  {!row.ingredientActive && " (ingredient inactive)"}</td></tr>;
            })}</tbody>
          </table></div>}
      </details>
    </> : <p>Check the stock and portion quantities to calculate capacity.</p>}
  </aside>;
}
