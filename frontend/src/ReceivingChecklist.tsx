import { useState } from "react";

type Line = { ingredientId: number; ingredientName: string; unit: string; remainingQuantity: number | string };
type Order = { poNumber: string; supplierId: number; supplierName: string; items: Line[] };
const quantity = new Intl.NumberFormat("en-BD", { maximumFractionDigits: 3 });

export default function ReceivingChecklist({ orders }: { orders: Order[] }) {
  const [supplier, setSupplier] = useState("");
  const suppliers = new Map<number, string>();
  const totals = new Map<string, { name: string; unit: string; amount: number; orders: Set<string> }>();
  for (const order of orders) {
    for (const item of order.items) {
      const remaining = Number(item.remainingQuantity);
      if (!Number.isFinite(remaining) || remaining <= 0) continue;
      suppliers.set(order.supplierId, order.supplierName);
      if (supplier && String(order.supplierId) !== supplier) continue;
      const key = item.ingredientId + "/" + item.unit;
      const row = totals.get(key) ?? { name: item.ingredientName, unit: item.unit, amount: 0, orders: new Set<string>() };
      row.amount += remaining;
      row.orders.add(order.poNumber);
      totals.set(key, row);
    }
  }
  const rows = [...totals].sort(([, a], [, b]) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit));
  if (!suppliers.size) return null;
  return <details className="purchasing-panel">
    <summary>Incoming ingredients ({rows.length})</summary>
    <label>Delivery supplier <select value={supplier} onChange={e => setSupplier(e.target.value)}>
      <option value="">All suppliers</option>
      {supplier && !suppliers.has(Number(supplier)) && <option value={supplier}>Previously selected supplier</option>}
      {[...suppliers].sort((a, b) => a[1].localeCompare(b[1]) || a[0] - b[0]).map(([id, name]) =>
        <option key={id} value={id}>{name} (#{id})</option>)}
    </select></label>
    {rows.length === 0 ? <p>No remaining deliveries for this supplier.</p> :
    <div className="purchasing-table-wrap"><table className="purchasing-table">
      <thead><tr><th>Ingredient</th><th>Still due</th><th>Purchase orders</th></tr></thead>
      <tbody>{rows.map(([key, row]) => <tr key={key}>
        <td>{row.name}</td><td>{quantity.format(row.amount)} {row.unit}</td>
        <td>{[...row.orders].join(", ")}</td>
      </tr>)}</tbody>
    </table></div>}
  </details>;
}
