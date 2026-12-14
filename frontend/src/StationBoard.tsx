import {KitchenAlert} from "./KitchenDelay";
import OrderProgress from "./OrderProgress";
import {DishClock,ChefPace,due,type Timing} from "./DishClock";
import "./StationBoard.css";
import PrepSummary from "./PrepSummary";
import { pickupPriority, waitingLabel } from "./pickupPriority";
import { useCallback, useEffect, useRef, useState } from "react";

type Ticket = Timing & {id:number; orderNumber:string; tableNumber:number|null; station:string; dish:string; quantity:number;
  extras:string[]; spice:string; note:string|null; state:string; chef:number|null; waiter:number|null; shared:boolean; readySince?:string|null};
type Coverage = {id:number; name:string; station:string|null};
type Props = {role:"admin"|"chef"|"waiter"; credential:string; alertPickup?:()=>void};
const stations = ["HOT_KITCHEN","COLD_KITCHEN","BEVERAGE","DESSERT"];
const label = (s:string) => s.replaceAll("_"," ").toLowerCase();

export default function StationBoard({role,credential,alertPickup}:Props) {
  const [tickets,setTickets] = useState<Ticket[]>([]);
  const [chefs,setChefs] = useState<Coverage[]>([]);
  const [filter,setFilter] = useState("");
  const [error,setError] = useState("");
  const [actionError,setActionError] = useState("");
  const [busy,setBusy] = useState(false);
  const [loaded,setLoaded] = useState(false);
  const seen = useRef(new Map<number,number>());
  const sequence = useRef(0);
  const url = window.location.protocol+"//"+window.location.hostname+":8090/api/"+role+"/station-tasks";
  const headers = useCallback((): Record<string,string> => role==="admin" ?
    {"X-Admin-Key":credential} : {Authorization:"Bearer "+credential},[role,credential]);
  const load = useCallback(async () => {
    const seq = ++sequence.current;
    try {
      const r = await fetch(url,{headers:headers(),cache:"no-store"});
      if (!r.ok) throw Error("Station board unavailable (HTTP "+r.status+").");
      const data = await r.json();
      if (!Array.isArray(data.tickets) || !Array.isArray(data.chefs)) throw Error("Invalid station board response.");
      if (seq !== sequence.current) return;
      const rows:Ticket[] = data.tickets;
      const now = Date.now();
      const shouldAlert = (t:Ticket) => !seen.current.has(t.id) ||
        (t.shared && now - (seen.current.get(t.id) ?? 0) >= 120000);
      const alertIds = new Set(rows.filter(shouldAlert).map(t=>t.id));
      if (role==="waiter" && alertIds.size > 0) {
        alertPickup?.();
        if (typeof navigator.vibrate==="function") navigator.vibrate(180);
        if (document.hidden && "Notification" in window && Notification.permission==="granted") {
          new Notification("Station pickup ready",{body:"Open the waiter board for dishes and tables.",tag:"station-pickup"});
        }
      }
      seen.current = new Map(rows.map(t=>[t.id,alertIds.has(t.id) ? now : seen.current.get(t.id) ?? now]));
      setTickets(rows); setChefs(data.chefs); setLoaded(true); setError("");
    } catch (e) { if (seq===sequence.current) setError(e instanceof Error ? e.message : "Station refresh failed."); }
  },[url,headers,role,alertPickup]);
  useEffect(()=>{
    void load();
    const timer=window.setInterval(()=>void load(),5000);
    return ()=>{window.clearInterval(timer); sequence.current++;};
  },[load]);
  async function change(path:string,method:string,body:object) {
    setBusy(true); setActionError("");
    try {
      const r=await fetch(url+path,{method,headers:{...headers(),"Content-Type":"application/json"},body:JSON.stringify(body)});
      if (!r.ok) {
        const data=await r.json().catch(()=>({}));
        throw Error(data.detail || data.message || "Update rejected (HTTP "+r.status+").");
      }
    } catch(e) {setActionError(e instanceof Error ? e.message : "Station update failed.");}
    finally {await load(); setBusy(false);}
  }
  const [query,search] = useState("");
  const [stage,selectStage] = useState("");
  const [kind,selectKind] = useState("");
  const [focus,pin] = useState("");

  const chef = role === "chef";

  const q = query.trim().toLowerCase();

  const table = q.match(
    /^(?:table\s*|#)?(\d+)$/
  );

  const focused =
    chef &&
    focus &&
    tickets.some(
      ticket => ticket.orderNumber === focus
    );

  useEffect(() => {
    if (focus && !focused) {
      pin("");
    }
  },[focus,focused]);

  const matches = tickets.filter(ticket => {

    if (focused) {
      return ticket.orderNumber === focus;
    }

    if (
      filter &&
      ticket.station !== filter
    ) {
      return false;
    }

    if (!chef) return true;

    if (
      kind &&
      (
        ticket.tableNumber == null
          ? "pickup"
          : "table"
      ) !== kind
    ) {
      return false;
    }

    if (table) {
      return ticket.tableNumber === Number(table[1]);
    }

    return !q || [
      ticket.orderNumber,
      ticket.dish,
      ticket.spice,
      ticket.note,
      ...ticket.extras
    ].some(value =>
      value?.toLowerCase().includes(q)
    );
  });

  const shown = matches.filter(ticket =>
    !chef ||
    focused ||
    !stage ||
    ticket.state === stage
  );

  function clearQueue() {
    pin("");
    search("");
    selectStage("");
    selectKind("");
    setFilter("");
  }
  const [now,tick]=useState(Date.now);

  useEffect(()=>{
    if(role==="waiter")return;

    const id=window.setInterval(()=>{
      tick(Date.now());
    },1000);

    return ()=>clearInterval(id);
  },[role]);

  const delays=tickets.filter(t=>due(t)<now).length;

  const priority=(t:Ticket)=>
    due(t)<=now+120000 ? due(t) : Infinity;

  if(role==="waiter"){
    shown.sort(pickupPriority);
  } else {
    shown.sort((a,b)=>priority(a)-priority(b));
  }
  return <section className="analytics-panel kd-stations" aria-label="Station tickets">
    <h2>{role==="waiter" ? "Dish pickups" : "Station tickets"}</h2>
    {role==="admin" && !error && (
      <KitchenAlert
        tickets={tickets}
        now={now}
      />
    )}

    {role==="admin" && loaded && !error && (
      <OrderProgress tickets={tickets} now={now}/>
    )}

    {role==="admin" && (
      <ChefPace url={url} credential={credential}/>
    )}

    {role!=="waiter" && delays>0 && (
      <div role="status" className="delay-count">
        {delays} overdue across all stations /
        {" "}{shown.filter(t=>due(t)<now).length} in this view
      </div>
    )}

    {(actionError || error) && <p role="alert">{actionError || error}</p>}
    {role==="admin" && <details><summary>Chef station coverage</summary>
      {chefs.map(c=><label key={c.id}>{c.name} <select disabled={busy} value={c.station??""}
        onChange={e=>void change("/coverage/"+c.id,"PUT",{station:e.target.value||null})}>
        <option value="">All stations</option>{stations.map(s=><option key={s} value={s}>{label(s)}</option>)}</select></label>)}
    </details>}
    <label>Station <select disabled={!!focused} value={filter} onChange={e=>setFilter(e.target.value)}>
      <option value="">All stations</option>{stations.map(s=><option key={s} value={s}>{label(s)}</option>)}
    </select></label>
    {chef && (
      <div className="chef-tools">

        {focused ? (
          <>

            <strong>
              Focused order / {focus}
            </strong>

            <button
              onClick={() => pin("")}
            >
              Back to queue
            </button>

          </>
        ) : (
          <>

            <input
              type="search"
              aria-label="Search tickets"
              placeholder="Table, KD number, dish or note"
              value={query}
              onChange={event =>
                search(event.target.value)
              }
            />

            <select
              aria-label="Service type"
              value={kind}
              onChange={event =>
                selectKind(event.target.value)
              }
            >

              <option value="">
                All service types
              </option>

              <option value="table">
                Dine in
              </option>

              <option value="pickup">
                Takeaway
              </option>

            </select>

            {["","QUEUED","COOKING"].map(status => (

              <button
                key={status}
                aria-pressed={stage === status}
                onClick={() =>
                  selectStage(status)
                }
              >

                {status ? label(status) : "All"} ({
                  matches.filter(ticket =>
                    !status ||
                    ticket.state === status
                  ).length
                })

              </button>

            ))}

            <button onClick={clearQueue}>
              Reset
            </button>

          </>
        )}

        <small role="status">

          {shown.length} tickets / {
            shown.reduce(
              (sum,ticket) =>
                sum + ticket.quantity,
              0
            )
          } servings

        </small>

      </div>
    )}

    {!error && shown.length===0 && <p>{loaded ? "No station tickets in this view." : "Loading station tickets..."}</p>}
    {role!=="waiter" && !error && <PrepSummary lines={shown} />}
    <div className="st-grid">{shown.map(t=>{
      const next=role==="chef" ? ({QUEUED:"COOKING",COOKING:"READY"} as Record<string,string>)[t.state] :
        role==="waiter" && t.state==="READY" ? "SERVED" : undefined;
      return <article key={t.id} className="st-card" data-state={t.state}>
        <header><span>{t.tableNumber == null ? "TAKEAWAY - Pack separately" : "Table "+t.tableNumber}</span><em>{label(t.station)}</em></header>
        <strong>{t.quantity} × {t.dish}</strong><small>{t.orderNumber}</small>

        {chef && !focused && (
          <button
            className="chef-focus"
            onClick={() => pin(t.orderNumber)}
          >
            Focus order
          </button>
        )}
        <div className="st-tags">

          {t.spice && (
            <span>{t.spice}</span>
          )}

          {t.extras.map((extra,index) => (
            <span key={index}>
              {extra}
            </span>
          ))}

        </div>

        {t.note && (
          <aside>
            <b>Kitchen note</b>
            {t.note}
          </aside>
        )}
        {role!=="waiter" && (
          <DishClock ticket={t} now={now}/>
        )}

        <p className="st-state">{label(t.state)}{role==="admin" && t.chef ? " · "+(chefs.find(c=>c.id===t.chef)?.name??"Chef #"+t.chef) : ""}
          {t.shared ? " · open to all waiters" : ""}</p>
        {role==="waiter" && <small>{waitingLabel(t, Date.now())}</small>}
        {next && <button className="manager-link-button" disabled={busy} onClick={()=>void change(
          "/"+encodeURIComponent(t.orderNumber)+"/"+t.id,"PATCH",{state:next})}>
          {next==="COOKING" ? "Start dish" : next==="READY" ? "Ready for pickup" : "Mark dish served"}</button>}
      </article>;
    })}</div>
  </section>;
}
