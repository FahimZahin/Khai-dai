type Line = {remainingQuantity:number|string; unitCost:number|string};
type Order = {supplierId:number; supplierName:string; items:Line[]};

function scaled(value:number|string, places:number) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(String(value).trim());
  if (!match) return null;
  const fraction = match[2] ?? "";
  if (/[1-9]/.test(fraction.slice(places))) return null;
  return BigInt(match[1] + fraction.slice(0,places).padEnd(places,"0"));
}

export function incomingValue(orders:Order[]) {
  const suppliers = new Map<number,{id:number;name:string;count:number;paisa:bigint;known:boolean}>();
  for (const order of orders) {
    const row = suppliers.get(order.supplierId) ??
      {id:order.supplierId,name:order.supplierName,count:0,paisa:0n,known:true};
    let open = false;
    for (const item of order.items) {
      const units = scaled(item.remainingQuantity,3);
      if (units === 0n) continue;
      open = true;
      const price = scaled(item.unitCost,2);
      if (units === null || price === null) row.known = false;
      else row.paisa += (units*price + 500n)/1000n;
    }
    if (open) { row.count++; suppliers.set(row.id,row); }
  }
  return [...suppliers.values()].sort((a,b) => Number(b.known)-Number(a.known) ||
    (a.known && a.paisa !== b.paisa ? (a.paisa>b.paisa ? -1 : 1) : a.name.localeCompare(b.name) || a.id-b.id));
}

export default function SupplierPipeline({orders}:{orders:Order[]}) {
  const rows = incomingValue(orders);
  if (!rows.length) return null;
  return <details className="purchasing-panel">
    <summary>Undelivered purchase value by supplier</summary>
    <p>Remaining quantity at the purchase order price. Values are rounded per line.</p>
    <div className="purchasing-table-wrap"><table className="purchasing-table">
      <thead><tr><th>Supplier</th><th>Open orders</th><th>Undelivered value (BDT)</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}><th scope="row">{r.name} (#{r.id})</th><td>{r.count}</td>
        <td>{r.known ? (r.paisa/100n).toLocaleString("en-BD")+"."+String(r.paisa%100n).padStart(2,"0") : "Unavailable"}</td>
      </tr>)}</tbody>
    </table></div>
  </details>;
}
