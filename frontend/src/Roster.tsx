import WeekPlan from "./WeekPlan";
import {useEffect,useState} from "react";

import "./Roster.css";

type Slot={
  id:number;
  worker:number;
  name:string;
  role:string;
  day:string;
  begin:number;
  finish:number;
  arrival:number|null;
  decision:string;
};

type Staff={
  id:number;
  name:string;
  active:boolean;
  role:string;
};

const date=(ms:number)=>
  new Date(ms+21600000)
    .toISOString()
    .slice(0,10);

const time=(ms:number)=>
  new Date(ms+21600000)
    .toISOString()
    .slice(11,16);

const away=(r:Slot)=>
  ["PAID","UNPAID"].includes(r.decision);

export function attendance(
  r:Slot,
  now:number
){

  if(away(r)) {
    return r.decision+" leave";
  }

  if(r.arrival!=null) {

    return r.arrival>r.begin

      ?"Late "+
        Math.ceil(
          (r.arrival-r.begin)/60000
        )+
        " min"

      :"On time";
  }

  return now>=r.finish

    ?"Absent"

    :now>=r.begin

    ?"Awaiting clock-in"

    :"Upcoming";
}

export default function Roster({
  role,
  secret,
  staff=[]
}:{
  role:string;
  secret:string;
  staff?:Staff[];
}) {

  const admin=role==="admin";

  const [day,pick]=useState(
    ()=>date(Date.now())
  );

  const [rows,set]=useState<Slot[]|null>(
    null
  );

  const [error,fail]=useState("");

  const [busy,lock]=useState(false);

  const [version,reload]=useState(0);

  const [begin,start]=useState("09:00");

  const [finish,end]=useState("17:00");

  const url=
    location.protocol+
    "//"+
    location.hostname+
    ":8090/api/"+
    role+
    "/roster";

  const key=admin
    ?"X-Admin-Key"
    :"Authorization";

  const value=admin
    ?secret
    :"Bearer "+secret;

  useEffect(()=>{

    if(!day)return;

    const c=new AbortController();

    let timer=0;

    async function load(){

      try {

        const r=await fetch(
          url+"?day="+day,
          {
            headers:{
              [key]:value
            },

            signal:c.signal,

            cache:"no-store"
          }
        );

        if(!r.ok)throw Error();

        const data=await r.json();

        if(!Array.isArray(data)){
          throw Error();
        }

        if(!c.signal.aborted){
          set(data);
        }

      } catch {

        if(!c.signal.aborted){
          set(null);
        }
      }

      if(!c.signal.aborted){

        timer=window.setTimeout(
          load,
          30000
        );
      }
    }

    void load();

    return ()=>{

      c.abort();

      clearTimeout(timer);
    };

  },[
    url,
    key,
    value,
    day,
    version
  ]);

  async function post(
    path:string,
    worker?:number
  ){

    if(
      path &&
      !confirm(
        "Confirm "+
        path.split("/").pop()+
        " for this shift?"
      )
    )return;

    lock(true);

    fail("");

    try {

      const r=await fetch(
        url+path,
        {
          method:"POST",

          headers:{
            [key]:value,
            "Content-Type":"application/json"
          },

          body:worker
            ?JSON.stringify({
              worker,
              day,
              begin,
              finish
            })
            :undefined
        }
      );

      if(!r.ok)throw Error();

    } catch {

      fail(
        "Could not confirm. Check for duplicate shifts, past times or an updated decision."
      );

    } finally {

      lock(false);

      reload(v=>v+1);
    }
  }

  return (

    <section className="kd-week">

      <h3>

        {admin
          ?"Team roster"
          :"My shifts"}

        {" / Dhaka"}

      </h3>

      <label>

        Week starting

        <input
          type="date"
          disabled={busy}
          value={day}
          onChange={e=>{
            set(null);
            pick(e.target.value);
          }}
        />

      </label>

      {admin&&day&&(
        <WeekPlan
          key={day}
          day={day}
          url={url}
          secret={secret}
          done={()=>reload(v=>v+1)}
        />
      )}

      {admin&&day&&(

        <form
          onSubmit={e=>{

            e.preventDefault();

            void post(
              "",
              Number(
                new FormData(
                  e.currentTarget
                ).get("worker")
              )
            );
          }}
        >

          <select
            name="worker"
            required
            aria-label="Employee"
          >

            <option value="">
              Select staff
            </option>

            {staff
              .filter(s=>s.active)
              .map(s=>(

                <option
                  key={s.id}
                  value={s.id}
                >

                  {s.name} #{s.id}

                  {" / "}

                  {s.role}

                </option>

              ))}

          </select>

          <button
            type="button"
            onClick={()=>{
              start("09:00");
              end("17:00");
            }}
          >
            Morning
          </button>

          <button
            type="button"
            onClick={()=>{
              start("15:00");
              end("23:00");
            }}
          >
            Evening
          </button>

          <input
            aria-label="Start"
            type="time"
            required
            value={begin}
            onChange={e=>
              start(e.target.value)
            }
          />

          <input
            aria-label="Finish"
            type="time"
            required
            value={finish}
            onChange={e=>
              end(e.target.value)
            }
          />

          <button
            disabled={
              busy ||
              begin>=finish
            }
          >
            Schedule {day}
          </button>

        </form>

      )}

      {error&&(

        <p role="alert">
          {error}
        </p>

      )}

      {!day

        ?"Choose a date"

        :!rows

        ?"Loading roster / retrying"

        :Array.from(
          {length:7},
          (_,i)=>{

            const d=date(
              Date.parse(
                day+"T00:00:00Z"
              )+86400000*i
            );

            const list=rows.filter(
              r=>r.day===d
            );

            const missing=[
              "CHEF",
              "WAITER"
            ].filter(k=>
              !list.some(
                r=>!away(r)&&r.role===k
              )
            );

            return (

              <div key={d}>

                <strong>{d}</strong>

                {admin&&missing.length>0&&(

                  <b>

                    {" No scheduled "}

                    {missing.join(" or ")}

                  </b>

                )}

                {!list.length&&!admin&&
                  " / No shift"
                }

                {list.map(r=>(

                  <p key={r.id}>

                    {r.name} #{r.worker}

                    {" / "}

                    {time(r.begin)}

                    {" - "}

                    {time(r.finish)}

                    {" / "}

                    {attendance(
                      r,
                      Date.now()
                    )}

                    {!away(r)&&
                      " / "+r.decision
                    }

                    {r.begin>Date.now()&&(

                      admin

                        ?r.decision==="REQUESTED"

                          ?[
                            "PAID",
                            "UNPAID",
                            "REJECTED"
                          ]

                          :away(r)
                            ?[]
                            :["REMOVE"]

                        :r.decision==="PLANNED"

                          ?["REQUEST"]

                          :[]

                    ).map(a=>(

                      <button
                        type="button"
                        disabled={busy}
                        key={a}
                        onClick={()=>
                          void post(
                            "/"+r.id+"/"+a
                          )
                        }
                      >

                        {a==="REQUEST"

                          ?"Request leave"

                          :a==="REMOVE"

                          ?"Remove shift"

                          :a==="REJECTED"

                          ?"Reject leave"

                          :"Approve "+a+" leave"}

                      </button>

                    ))}

                  </p>

                ))}

              </div>
            );
          }
        )
      }

    </section>
  );
}
