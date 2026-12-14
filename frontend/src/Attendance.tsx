import {useEffect,useState} from "react";
import "./Attendance.css";

export function TimeClock({
  url,
  token,
  update
}:{
  url:string;
  token:string;
  update:(paused:boolean)=>void;
}) {

  const [phase,set]=useState("");

  const [error,fail]=useState(false);

  const [busy,lock]=useState(false);

  useEffect(()=>{

    const c=new AbortController();

    fetch(url,{
      headers:{
        Authorization:"Bearer "+token
      },
      signal:c.signal,
      cache:"no-store"
    })
    .then(r=>r.ok?r.json():Promise.reject())
    .then(v=>{
      if(!c.signal.aborted) set(v.phase);
    })
    .catch(()=>{
      if(!c.signal.aborted) fail(true);
    });

    return ()=>c.abort();

  },[url,token]);

  async function punch(action:string){

    const leave=
      action==="break" ||
      action==="out";

    if(
      leave &&
      !window.confirm(
        "Hand over unfinished work and "+
        (action==="out"
          ?"clock out?"
          :"start your break?")
      )
    ) return;

    lock(true);

    try {

      const r=await fetch(
        url+"/"+action,
        {
          method:"POST",
          headers:{
            Authorization:"Bearer "+token
          }
        }
      );

      if(!r.ok) throw Error();

      set(
        leave
          ?action==="out"
            ?"OFF"
            :"BREAK"
          :"WORK"
      );

      update(leave);

      fail(false);

    } catch {

      fail(true);

    } finally {

      lock(false);
    }
  }

  const buttons=
    phase==="OFF"
      ?[["in","Clock in"]]
      :phase==="WORK"
      ?[
          ["break","Start break"],
          ["out","Clock out"]
        ]
      :phase==="BREAK"
      ?[
          ["resume","End break"],
          ["out","Clock out"]
        ]
      :[];

  return (
    <div className="kd-hours">

      <strong>
        Attendance / {phase||"Loading"}
      </strong>

      {buttons.map(([a,b])=>(
        <button
          type="button"
          disabled={busy}
          key={a}
          onClick={()=>void punch(a)}
        >
          {b}
        </button>
      ))}

      {error&&(
        <p role="alert">
          Refresh to verify your shift before retrying.
        </p>
      )}

    </div>
  );
}

type Row={
  worker:number;
  name:string;
  phase:string;
  start:number;
  stop:number|null;
};

export function daily(
  rows:Row[],
  day:string,
  now:number
){

  const start=Date.parse(
    day+"T00:00:00+06:00"
  );

  const totals=new Map<number,{
    name:string;
    work:number;
    rest:number;
    lines:Row[];
  }>();

  for(const r of rows){

    const ms=Math.max(
      0,
      Math.min(
        r.stop??now,
        start+86400000
      )-Math.max(start,r.start)
    );

    const v=totals.get(r.worker)??{
      name:r.name,
      work:0,
      rest:0,
      lines:[] as Row[]
    };

    v[r.phase==="WORK"?"work":"rest"]+=ms;

    v.lines.push(r);

    totals.set(r.worker,v);
  }

  return [...totals];
}

const time=(ms:number)=>
  new Date(ms).toLocaleString("en-GB",{
    timeZone:"Asia/Dhaka",
    dateStyle:"short",
    timeStyle:"short"
  });

const duration=(ms:number)=>
  Math.floor(ms/3600000)+"h "+
  Math.floor(ms/60000)%60+"m";

export function Attendance({
  adminKey
}:{
  adminKey:string;
}) {

  const [day,choose]=useState(()=>
    new Date(
      Date.now()+21600000
    ).toISOString().slice(0,10)
  );

  const [rows,set]=useState<Row[]|null>(null);

  const [error,fail]=useState(false);

  useEffect(()=>{

    set(null);

    fail(false);

    if(!day)return;

    const c=new AbortController();

    let timer=0;

    async function load(){

      try {

        const url=new URL(
          "/api/admin/staff/periods?day="+day,
          location.href
        );

        url.port="8090";

        const r=await fetch(url,{
          headers:{
            "X-Admin-Key":adminKey
          },
          signal:c.signal,
          cache:"no-store"
        });

        if(!r.ok)throw Error();

        const data=await r.json();

        if(!Array.isArray(data))throw Error();

        if(!c.signal.aborted){

          set(data);

          fail(false);
        }

      } catch {

        if(!c.signal.aborted)fail(true);
      }

      if(!c.signal.aborted){
        timer=window.setTimeout(load,30000);
      }
    }

    void load();

    return ()=>{
      c.abort();
      clearTimeout(timer);
    };

  },[day,adminKey]);

  return (
    <section className="kd-hours">

      <strong>Daily attendance / Dhaka</strong>

      <input
        aria-label="Attendance date"
        type="date"
        value={day}
        onChange={e=>choose(e.target.value)}
      />

      {error?(
        <p role="alert">
          Attendance unavailable. Retrying.
        </p>
      ):!day?(
        <p>Select a date.</p>
      ):!rows?(
        <p>Loading...</p>
      ):!rows.length?(
        <p>No attendance recorded.</p>
      ):(
        daily(rows,day,Date.now())
          .map(([id,v])=>(
            <details key={id}>

              <summary>

                {v.name} #{id}

                {" / Work "}

                {duration(v.work)}

                {" / Break "}

                {duration(v.rest)}

                {v.work>28800000&&(
                  <b>
                    {" Over 8h by "}
                    {duration(v.work-28800000)}
                  </b>
                )}

              </summary>

              {v.lines.map((r,i)=>(
                <p key={i}>

                  {r.phase}

                  {" / "}

                  {time(r.start)}

                  {" - "}

                  {r.stop
                    ?time(r.stop)
                    :"Open"}

                </p>
              ))}

            </details>
          ))
      )}

    </section>
  );
}
