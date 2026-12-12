import { useEffect, useState } from "react";

type Ticket = {id:number; tableNumber:number|null; dish:string; quantity:number; station:string;
  state:string; chef:number|null; shared:boolean; readySince:string|null};

export default function StationAttention({adminKey,openKitchen}:{adminKey:string;openKitchen:()=>void}) {
  const [tickets,setTickets] = useState<Ticket[] | null>(null);
  const [failed,setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let timer = 0;
    async function refresh() {
      try {
        const url = new URL("/api/admin/station-tasks",location.href);
        url.port = "8090";
        const response = await fetch(url,{headers:{"X-Admin-Key":adminKey},cache:"no-store",signal:controller.signal});
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!Array.isArray(data.tickets)) throw Error();
        if (!controller.signal.aborted) {setTickets(data.tickets);setFailed(false);}
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh,5000);
      }
    }
    void refresh();
    return () => {controller.abort();window.clearTimeout(timer);};
  },[adminKey]);
  const late = (tickets ?? []).filter(t=>t.state==="READY" && t.shared)
    .sort((a,b)=>(a.readySince ?? "").localeCompare(b.readySince ?? "") || a.id-b.id);
  const queued = (tickets ?? []).filter(t=>t.state==="QUEUED" && t.chef===null);
  return <section className="analytics-panel" aria-label="Kitchen attention">
    <h2>Kitchen attention</h2>
    {failed ? <p role="alert">Station data unavailable. Retrying in five seconds.</p> :
      !tickets ? <p>Loading station tickets...</p> :
      late.length+queued.length===0 ? <p>No overdue pickups or unassigned queued dishes.</p> :
      <div className="manager-stats">{[
        {title:"Pickup waiting 2+ min",rows:late},{title:"Waiting for a chef",rows:queued}
      ].filter(group=>group.rows.length).map(group=>
        <article className="manager-stat-card" key={group.title}>
          <h3>{group.title} ({group.rows.length})</h3>
          <ul>{group.rows.map(t=><li key={t.id}>{t.tableNumber == null ? "TAKEAWAY - Pack separately" : "Table "+t.tableNumber} · {t.quantity} × {t.dish}
            {" · "}{t.station.replaceAll("_"," ").toLowerCase()}</li>)}</ul>
        </article>)}</div>}
    <button type="button" className="manager-link-button" onClick={openKitchen}>View station board</button>
  </section>;
}
