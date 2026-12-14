import {useState} from "react";
import {due,type Timing} from "./DishClock";
import "./OrderProgress.css";

type Line = Timing & {
  id:number;
  orderNumber:string;
  tableNumber:number|null;
  quantity:number;
  dish:string;
  station:string;
};

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone:"Asia/Dhaka",
  hour:"2-digit",
  minute:"2-digit"
});

const units = (lines:Line[]) =>
  lines.reduce((n,t)=>n+t.quantity,0);

export default function OrderProgress({
  tickets,
  now
}:{
  tickets:Line[];
  now:number;
}) {

  const [mode,setMode] = useState("all");

  const groups = new Map<string,Line[]>();

  for(const t of tickets) {

    if(!groups.has(t.orderNumber)) {
      groups.set(t.orderNumber,[]);
    }

    groups.get(t.orderNumber)!.push(t);
  }

  const rows = Array.from(groups,([id,lines])=>{

    const open = lines.filter(
      t=>!["READY","SERVED"].includes(t.state)
    );

    const late = open.filter(t=>due(t)<now);

    const end = Math.max(...open.map(due));

    const queued = open.filter(
      t=>t.state==="QUEUED"
    ).length;

    const table = lines[0].tableNumber;

    const status = late.length
      ? "Overdue"
      : !open.length
      ? "Ready"
      : queued
      ? "Queued"
      : "Cooking";

    const target = queued
      ? queued+" waiting to start"
      : !open.length
      ? (table==null?"Check packing":"Check service")
      : !Number.isFinite(end)
      ? "Target unavailable"
      : end<now
      ? "Past final target"
      : "Final target "+clock.format(end)+" Dhaka";

    return {
      id,
      lines,
      open,
      late,
      table,
      status,
      target
    };

  }).sort((a,b)=>b.late.length-a.late.length);

  if(!rows.length) return null;

  const view = rows.filter(r=>
    mode==="all" ||
    (mode==="late"
      ? r.late.length>0
      : mode==="ready"
      ? !r.open.length
      : r.table==null)
  );

  return (
    <section
      className="kd-progress"
      aria-label="Order progress"
    >
      <header>
        <strong>Order progress / All stations</strong>

        <select
          aria-label="Order progress filter"
          value={mode}
          onChange={e=>setMode(e.target.value)}
        >
          <option value="all">
            All orders ({rows.length})
          </option>

          <option value="late">Overdue</option>
          <option value="ready">Ready</option>
          <option value="pickup">Takeaway</option>
        </select>
      </header>

      {!view.length && (
        <p>No matching orders.</p>
      )}

      <div>
        {view.map(r=>{

          const total = units(r.lines);
          const done = total-units(r.open);

          return (
            <details
              key={r.id}
              data-stage={r.status}
            >
              <summary>

                {r.table==null
                  ? "Takeaway"
                  : "Table "+r.table}

                {" / "}

                {r.status}

                <small>{r.id}</small>

                <progress
                  aria-label="Finished servings"
                  value={done}
                  max={total}
                />

                <span>
                  {done}/{total} prepared
                </span>

                <small>{r.target}</small>

              </summary>

              {r.lines.map(t=>(
                <p key={t.id}>

                  {t.quantity} x {t.dish}

                  {" / "}

                  {t.station}

                  <b>
                    {due(t)<now
                      ? Math.ceil((now-due(t))/60000)
                        +" min overdue"
                      : t.state}
                  </b>

                </p>
              ))}

            </details>
          );
        })}
      </div>
    </section>
  );
}
