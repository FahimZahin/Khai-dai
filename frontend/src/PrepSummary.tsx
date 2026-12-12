type Line = {
  station:string; dish:string; quantity:number; extras:string[]; spice:string;
  note:string|null; state:string; tableNumber:number|null;
};

export function matchingPrep(lines: Line[]) {
  const groups = new Map<string,{key:string; line:Line; servings:number; tickets:number; tables:Set<number>}>();
  for (const line of lines) {
    if (line.state !== "QUEUED") continue;
    const key = JSON.stringify([line.tableNumber==null,line.station,line.dish,line.spice,[...line.extras].sort(),line.note ?? ""]);
    const group = groups.get(key) ?? {key,line,servings:0,tickets:0,tables:new Set<number>()};
    group.servings += line.quantity;
    group.tickets++;
    if (line.tableNumber!=null) group.tables.add(line.tableNumber);
    groups.set(key,group);
  }
  return [...groups.values()].filter(g => g.servings > 1)
    .sort((a,b) => b.servings-a.servings || a.key.localeCompare(b.key));
}

export default function PrepSummary({lines}:{lines:Line[]}) {
  const groups = matchingPrep(lines);
  if (!groups.length) return null;
  return <details className="analytics-panel">
    <summary>Prep summary · matching servings</summary>
    <ul>{groups.map(g => <li key={g.key}>
      <strong>{g.servings} × {g.line.dish}</strong> · {g.line.station.replaceAll("_"," ").toLowerCase()}
      <div>{[g.line.spice,...g.line.extras,g.line.note].filter(Boolean).join(" · ")}</div>
      <small>{g.tickets} {g.tickets === 1 ? "ticket" : "tickets"} · {g.tables.size ? "Table "+[...g.tables].sort((a,b)=>a-b).join(", ") : "Takeaway"}</small>
    </li>)}</ul>
  </details>;
}
