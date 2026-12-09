type Movement = {
  ingredientId: number; ingredientName: string; unit: string;
  movementType: string; quantityChange: number | string;
};

export function summarizeUsage(rows: Movement[]) {
  const groups = new Map<string, { id: number; name: string; unit: string; used: number; restored: number }>();
  for (const row of rows) {
    const deduction = row.movementType === "ORDER_DEDUCTION";
    if (!deduction && row.movementType !== "ORDER_RESTORATION") continue;
    const key = JSON.stringify([row.ingredientId, row.unit]);
    const group = groups.get(key) ?? { id: row.ingredientId, name: row.ingredientName, unit: row.unit, used: 0, restored: 0 };
    const thousandths = Math.round(Number(row.quantityChange) * 1000);
    if (deduction) group.used -= thousandths;
    else group.restored += thousandths;
    groups.set(key, group);
  }
  return Array.from(groups.values()).sort((a,b) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit));
}

const format = (n: number) => (n / 1000).toLocaleString("en-BD", { maximumFractionDigits: 3 });

export default function OrderUsage({ rows }: { rows: Movement[] }) {
  const groups = summarizeUsage(rows);
  if (!groups.length) return null;
  return <details className="inventory-panel">
    <summary>Ingredient usage from orders ({groups.length})</summary>
    <p>Totals cover the matching recent movements below. A negative net means more stock was restored than deducted in this view.</p>
    <div className="inventory-table-wrapper"><table className="inventory-table" aria-label="Order ingredient usage">
      <thead><tr><th>Ingredient</th><th>Unit</th><th>Deducted</th><th>Restored</th><th>Net used</th></tr></thead>
      <tbody>{groups.map(g => <tr key={JSON.stringify([g.id,g.unit])}>
        <th scope="row">{g.name}</th><td>{g.unit}</td><td>{format(g.used)}</td>
        <td>{format(g.restored)}</td><td>{format(g.used - g.restored)}</td>
      </tr>)}</tbody>
    </table></div>
  </details>;
}
