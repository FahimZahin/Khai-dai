import "./ServingProgress.css";
type Item = {quantity:number; kitchenState?:string|null};
const stages = [
  ["QUEUED","Queued"], ["COOKING","Cooking"], ["READY","Ready for pickup"], ["SERVED","Served"]
] as const;

export default function ServingProgress({items,status}:{items:Item[];status:string}) {
  if (!["ACCEPTED","PREPARING","READY","SERVED"].includes(status) || !items.length) return null;
  const counts = new Map<string,number>();
  let total = 0;
  for (const item of items) {
    const state = item.kitchenState;
    if (!stages.some(([key]) => key === state) || !Number.isSafeInteger(item.quantity) || item.quantity < 1) return null;
    counts.set(state!, (counts.get(state!) ?? 0) + item.quantity);
    total += item.quantity;
  }
  const served = counts.get("SERVED") ?? 0;
  return <section className="serving-progress" aria-label="Serving progress">
    <h4>Delivery progress</h4>
    <p aria-live="polite">{served} of {total} servings delivered</p>
    <progress aria-label="Servings delivered" value={served} max={total}/>
    <ul>{stages.filter(([key])=>counts.has(key)).map(([key,label])=>
      <li key={key}>{label}: <strong>{counts.get(key)}</strong></li>)}</ul>
  </section>;
}
