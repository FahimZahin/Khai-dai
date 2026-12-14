import {
  useEffect,
  useRef,
  useState
} from "react";

import {due,type Timing} from "./DishClock";
import "./KitchenDelay.css";

type Ticket = Timing & {
  id:number;
  dish:string;
  orderNumber:string;
  tableNumber:number|null;
};

export function KitchenAlert({
  tickets,
  now
}:{
  tickets:Ticket[];
  now:number;
}) {

  const sent=useRef(new Set<number>());

  const urgent=tickets
    .filter(t=>now-due(t)>=300000)
    .sort((a,b)=>due(a)-due(b));

  useEffect(()=>{

    const fresh=urgent.filter(
      t=>!sent.current.has(t.id)
    );

    sent.current=new Set(
      urgent.map(t=>t.id)
    );

    if(
      fresh.length &&
      typeof Notification!=="undefined" &&
      Notification.permission==="granted"
    ) {
      try {
        new Notification("Kitchen delay",{
          body:fresh.length+
            " more dishes at least 5 minutes late",
          tag:"kd-delay"
        });
      } catch {
        // The on-screen alert remains available.
      }
    }

  },[urgent]);

  if(!urgent.length) return null;

  return (
    <aside
      className="kd-delay urgent"
      role="alert"
    >
      <strong>
        Kitchen attention required / 5+ minutes late
      </strong>

      {urgent.map(t=>(
        <div key={t.id}>

          {t.tableNumber==null
            ?"Takeaway"
            :"Table "+t.tableNumber}

          {" / "}

          {t.dish}

          {" / "}

          {Math.floor(
            (now-due(t))/60000
          )} min late

          <small>{t.orderNumber}</small>

        </div>
      ))}
    </aside>
  );
}

type Item = {
  kitchenState?:string|null;
  cookStarted?:string|null;
  preparationTimeMinutes:number;
};

export function GuestTime({
  items,
  status
}:{
  items:Item[];
  status:string;
}) {

  const [now,set]=useState(Date.now);

  const active=[
    "ACCEPTED",
    "PREPARING"
  ].includes(status);

  useEffect(()=>{

    if(!active) return;

    const timer=window.setInterval(
      ()=>set(Date.now()),
      10000
    );

    return ()=>clearInterval(timer);

  },[active]);

  if(!active) return null;

  const ends=items
    .filter(i=>i.kitchenState==="COOKING")
    .map(i=>
      due({
        state:"COOKING",
        started:i.cookStarted,
        minutes:i.preparationTimeMinutes
      })
    );

  if(!ends.length) return null;

  const late=ends.some(e=>e<now);

  const pending=items.some(
    i=>i.kitchenState==="QUEUED" ||
       !i.kitchenState
  ) || ends.includes(Infinity);

  const minutes=Math.ceil(
    (Math.max(...ends)-now)/60000
  );

  return (
    <aside
      role="status"
      className={
        "kd-delay"+(late?" urgent":"")
      }
    >
      {late
        ?"Your meal is taking longer than planned. We will update you when it is ready."
        :pending
        ?"Cooking has started. Waiting for the remaining dish estimates."
        :"Estimated cooking time left / "+
          Math.max(1,minutes)+" min"
      }
    </aside>
  );
}
