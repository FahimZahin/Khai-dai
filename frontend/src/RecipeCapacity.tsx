type Row = { ingredientName:string; currentStock:number|string; quantityPerServing:number|string; ingredientActive:boolean };

function thousandths(value:number|string) {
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

export default function RecipeCapacity({rows}:{rows:Row[]}) {
  if (!rows.length) return null;
  const result = capacity(rows);
  return <aside className="recipe-panel" aria-label="Recipe capacity">
    <h4>Servings available from current stock</h4>
    {result ? <>
      <strong>{result.servings} whole {result.servings === "1" ? "serving" : "servings"}</strong>
      <p>Limiting ingredients: {result.names.join(", ")}</p>
      <small>Estimate for this dish alone. Other dishes can use the same stock.</small>
    </> : <p>Check the stock and portion quantities to calculate capacity.</p>}
  </aside>;
}
