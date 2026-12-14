import {useEffect,useState} from "react";
import "./Payroll.css";

type Row={
  id:number;
  name:string;
  role:string;
  completed:number;
  averageMinutes:number|null;
  unfinished:boolean;

  sheet:{
    basis:string;
    employee:string;
    rate:number;
    extra:number;
    regularMs:number;
    extraMs:number;
    revision:number;
    amount:number;
    paidLeave?:number; unpaidLeave?:number; paidAt:number|null;
  };
};

const current=()=>
  new Date(
    Date.now()+21600000
  ).toISOString().slice(0,7);

const hours=(ms:number)=>
  (ms/3600000).toFixed(2);

const money=(n:number)=>
  "BDT "+n.toFixed(2);

export default function Payroll({
  adminKey
}:{
  adminKey:string;
}) {

  const [month,choose]=useState(current);

  const [rows,set]=useState<Row[]>([]);

  const [error,fail]=useState("");

  const [busy,lock]=useState(false);

  const [version,refresh]=useState(0);

  const api=
    location.protocol+"//"+
    location.hostname+
    ":8090/api/admin/staff/payroll";

  const query="?month="+month;

  useEffect(()=>{

    set([]);

    fail("");

    if(!month)return;

    const c=new AbortController();

    fetch(api+query,{
      headers:{
        "X-Admin-Key":adminKey
      },
      cache:"no-store",
      signal:c.signal
    })
    .then(r=>
      r.ok?r.json():Promise.reject()
    )
    .then(v=>{
      if(!c.signal.aborted)set(v);
    })
    .catch(()=>{
      if(!c.signal.aborted){
        fail("Could not load payroll.");
      }
    });

    return ()=>c.abort();

  },[
    api,
    query,
    adminKey,
    version,
    month
  ]);

  async function save(
    r:Row,
    form?:FormData
  ) {

    const s=r.sheet;

    if(
      !form &&
      !confirm(
        "Already paid "+
        money(s.amount)+
        " to "+
        r.name+
        " for "+
        month+
        "? This locks the record."
      )
    )return;

    lock(true);

    fail("");

    try {

      const reply=await fetch(
        api+"/"+r.id+query,
        {
          method:"POST",

          headers:{
            "X-Admin-Key":adminKey,
            "Content-Type":"application/json"
          },

          body:JSON.stringify({
            revision:s.revision,
            expected:s.amount,
            paid:!form,
            basis:form?.get("basis"),
            rate:Number(form?.get("rate")),
            extra:Number(form?.get("extra"))
          })
        }
      );

      if(!reply.ok)throw Error();

      refresh(v=>v+1);

    } catch {

      fail(
        "Could not confirm the change. Refresh and verify before retrying."
      );

    } finally {

      lock(false);
    }
  }

  return (
    <section className="kd-pay">

      <h2>Monthly payroll</h2>

      <input
        type="month"
        aria-label="Payroll month"
        value={month}
        max={current()}
        disabled={busy}
        onChange={e=>{
          set([]);
          choose(e.target.value);
        }}
      />

      <button
        type="button"
        disabled={busy}
        onClick={()=>refresh(v=>v+1)}
      >
        Refresh
      </button>

      <p>
        Dhaka / Closed work periods only.
        Monthly pay is fixed.
        Overtime starts after 8 hours per day.
      </p>

      {error&&(
        <p role="alert">{error}</p>
      )}

      {rows.length>0&&(
        <strong>

          Configured gross{" "}

          {money(
            rows.reduce(
              (n,r)=>n+r.sheet.amount,
              0
            )
          )}

          {" / Recorded paid "}

          {money(
            rows.reduce(
              (n,r)=>n+(
                r.sheet.paidAt
                  ?r.sheet.amount
                  :0
              ),
              0
            )
          )}

        </strong>
      )}

      {["CHEF","WAITER"].map(role=>(

        <div key={role}>

          <h3>
            {role} / Most completed first
          </h3>

          {rows
            .filter(r=>r.role===role)
            .sort((a,b)=>
              b.completed-a.completed
            )
            .map(r=>{

              const s=r.sheet;

              return (
                <article
                  key={s.revision+"-"+r.id}
                >
          <p>
            Leave for review /
            {" "}{s.paidLeave??0} paid,
            {" "}{s.unpaidLeave??0} unpaid.
            No automatic pay adjustment.
          </p>

                  <strong>

                    {s.paidAt
                      ?s.employee
                      :r.name}

                    {" #"}{r.id}

                    {" / "}{month}

                  </strong>

                  <p>

                    {r.completed}{" "}

                    {role==="CHEF"
                      ?"timed dishes / prep"
                      :"completed calls / acknowledgement"}

                    {" average "}

                    {r.averageMinutes==null
                      ?"unavailable"
                      :r.averageMinutes.toFixed(1)+" min"}

                  </p>

                  <p>

                    Regular {hours(s.regularMs)} h

                    {" / Overtime "}

                    {hours(s.extraMs)} h

                    {r.unfinished
                      ?" / Open work excluded"
                      :""}

                  </p>

                  <p>

                    {s.revision
                      ?s.basis+" "+
                       money(s.rate)+
                       " / OT per hour "+
                       money(s.extra)+
                       " / Gross "+
                       money(s.amount)
                      :"Rates required"}

                  </p>

                  {s.paidAt?(

                    <p>
                      Paid record /{" "}
                      {new Date(
                        s.paidAt
                      ).toLocaleString(
                        "en-GB",
                        {timeZone:"Asia/Dhaka"}
                      )}
                    </p>

                  ):(

                    <form
                      onSubmit={e=>{

                        e.preventDefault();

                        void save(
                          r,
                          new FormData(
                            e.currentTarget
                          )
                        );
                      }}
                    >

                      <select
                        name="basis"
                        defaultValue={s.basis}
                        aria-label="Salary type"
                      >
                        <option>HOURLY</option>
                        <option>MONTHLY</option>
                      </select>

                      <label>
                        Base BDT

                        <input
                          required
                          name="rate"
                          type="number"
                          step=".01"
                          min=".01"
                          defaultValue={s.rate}
                        />
                      </label>

                      <label>
                        OT BDT/h

                        <input
                          required
                          name="extra"
                          type="number"
                          step=".01"
                          min="0"
                          defaultValue={s.extra}
                        />
                      </label>

                      <button disabled={busy}>
                        Save rates
                      </button>

                      <button
                        type="button"
                        disabled={
                          busy ||
                          r.unfinished ||
                          !s.amount ||
                          month>=current()
                        }
                        onClick={()=>
                          void save(r)
                        }
                      >
                        Record saved amount as paid
                      </button>

                    </form>

                  )}

                  {!!s.paidAt&&(

                    <button
                      type="button"
                      onClick={e=>{

                        const el=
                          e.currentTarget.closest(
                            "article"
                          )!;

                        el.classList.add(
                          "pay-print"
                        );

                        try {

                          window.print();

                        } finally {

                          el.classList.remove(
                            "pay-print"
                          );
                        }
                      }}
                    >
                      Print payslip
                    </button>

                  )}

                </article>
              );
            })}

        </div>
      ))}

    </section>
  );
}
