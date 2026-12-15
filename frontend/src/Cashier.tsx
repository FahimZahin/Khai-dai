import {useState,useEffect} from "react";
import "./Cashier.css";

type Till={
  id:string;
  active:string|null;
  opened:number;
  expected:number;
  opening:number;
  counted:number;
};

type Bill={
  id:string;
  state:string;
  tableNo:number;
  created:number;
  details:string;
  food:number;
  credit:number;
  online:number;
  vat:number;
  service:number;
  discount:number;
  due:number;
  cash:number;
  reason:string;
};

type Data={
  tills:Till[];

  bills:Bill[];

  entries:{
    id:string;
    bill:string;
    posted:number;
    note:string;
    amount:number;
  }[];

  checks:{
    number:string;
    created:number;
    details:string;
    online:boolean;
    total:number;
  }[];
};

const money=(v:number)=>
  "BDT "+(v/100).toFixed(2);

const when=(t:number)=>
  new Date(t).toLocaleString(
    "en-GB",
    {timeZone:"Asia/Dhaka"}
  );

export function paisa(v:string){

  if(!/^\d{1,9}(\.\d{1,2})?$/.test(v.trim())) {

    throw Error(
      "Enter a positive amount or zero with up to two decimal places."
    );
  }

  return Math.round(Number(v)*100);
}

export function share(
  balance:number,
  n:number
){
  return Math.ceil(balance/n);
}

export default function Cashier({adminKey,restricted=false}:{adminKey:string;restricted?:boolean}) {

  const url=
    location.protocol+
    "//"+
    location.hostname+
    ":8090/api/admin/cashier";

  const [data,set]=useState<Data|null>(null);

  const [error,fail]=useState("");

  const [busy,lock]=useState(false);

  const [table,choose]=useState(0);

  const [version,refresh]=useState(0);

  const [selected,select]=useState<string[]>([]);

  useEffect(()=>{

    const c=new AbortController();

    set(null);

    select([]);

    fetch(url+"?table="+table,{

      headers:{
        "X-Admin-Key":adminKey
      },

      cache:"no-store",

      signal:c.signal
    })

    .then(r=>
      r.ok?r.json():Promise.reject()
    )

    .then(d=>{
      if(!c.signal.aborted)set(d);
    })

    .catch(()=>{
      if(!c.signal.aborted) {
        fail("Cashier unavailable. Check the backend and refresh.");
      }
    });

    return ()=>c.abort();

  },[
    table,
    version,
    adminKey,
    url
  ]);

  const till=data?.tills.find(
    t=>t.active
  );

  async function send(
    path:string,
    body:object
  ){

    lock(true);

    fail("");

    try {

      const r=await fetch(
        url+"/"+path,
        {
          method:"POST",

          headers:{
            "X-Admin-Key":adminKey,
            "Content-Type":"application/json"
          },

          body:JSON.stringify({
            till:till?.id,
            ...body
          })
        }
      );

      if(!r.ok)throw Error();

    } catch {

      fail(
        "Check the refreshed bill and drawer before retrying. Verify order selection, reservation and balance."
      );

    } finally {

      refresh(v=>v+1);

      lock(false);
    }
  }

  function amount(
    path:string,
    expected:number,
    suggested:string
  ){

    const raw=prompt(

      path==="open"

        ?"Opening float in BDT"

        :path==="close"

        ?"Counted drawer cash in BDT"

        :"Cash received in BDT",

      suggested
    );

    if(raw===null)return;

    try {

      const value=paisa(raw);

      let note="Cash";

      if(path==="close" && value!==expected){

        note=prompt(
          "Drawer difference "+
          money(value-expected)+
          ". Explain why (150 characters maximum)."
        )?.trim()??"";

        if(
          !note ||
          note.length>150 ||
          note.toLowerCase()==="cash"
        ){

          throw Error(
            "Enter a specific reason for the drawer difference."
          );
        }
      }

      if(
        path.includes("/") &&
        (
          !value ||
          value>Number(suggested)*100+0.01
        )
      ) {

        throw Error(
          "Enter a payment up to the balance."
        );
      }

      if(
        confirm(
          "Record "+
          money(value)+
          " for "+
          path+
          "?"
        )
      ) {

        void send(
          path,
          {
            amount:value,
            expected,
            note
          }
        );
      }

    } catch(e) {

      fail(String(e));
    }
  }

  function reverse(b:Bill){

    const action=b.state==="OPEN"
      ?"void"
      :"refund";

    const note=prompt(
      "Reason for "+action+
      " (150 characters maximum)"
    );

    if(
      note?.trim() &&

      confirm(
        "Confirm "+
        action+
        " and return of "+
        money(b.cash)+
        " in cash?"
      )
    ) {

      void send(
        b.id+"/"+action,
        {
          expected:b.cash,
          amount:0,
          note
        }
      );
    }
  }

  return (
    <section className="kd-cash">

      <h2>Table billing</h2>

      <button
        disabled={busy}
        onClick={()=>refresh(v=>v+1)}
      >
        Refresh cashier
      </button>

      {error&&(
        <p role="alert">{error}</p>
      )}

      {data&&(

        <fieldset disabled={busy}>

          <article>

            <h3>Cashier drawer</h3>

            {till?(

              <>

                <p>
                  Float {money(till.opening)}

                  {" / Expected "}

                  {money(till.expected)}
                </p>

                <button
                  onClick={()=>
                    amount(
                      "close",
                      till.expected,
                      ""
                    )
                  }
                >
                  Close drawer
                </button>

              </>

            ):(

              <button
                onClick={()=>
                  amount("open",0,"0")
                }
              >
                Open drawer
              </button>

            )}

            <details>

              <summary>
                Drawer history
              </summary>

              {data.tills
                .filter(t=>!t.active)
                .map(t=>(

                  <p key={t.id}>

                    {when(t.opened)}

                    {" / Counted "}

                    {money(t.counted)}

                    {" / Difference "}

                    {money(
                      t.counted-t.expected
                    )}

                  </p>

                ))}

            </details>

          </article>

          <form
            onSubmit={e=>{

              e.preventDefault();

              const n=Number(
                new FormData(
                  e.currentTarget
                ).get("table")
              );

              if(n===table) {

                refresh(v=>v+1);

              } else {

                choose(n);
              }
            }}
          >

            <label>

              Table number

              <input
                name="table"
                type="number"
                min="1"
                defaultValue={table||""}
              />

            </label>

            <button>Find orders</button>

          </form>

          {table>0&&(

            <article>

              <h3>
                Table {table} / Select one visit only
              </h3>

              {!data.checks.length&&(
                <p>No eligible served orders.</p>
              )}

              {data.checks.map(o=>(

                <label
                  key={o.number}
                  className="kd-check"
                >

                  <input
                    type="checkbox"

                    checked={
                      selected.includes(o.number)
                    }

                    onChange={e=>
                      select(

                        e.target.checked

                          ?[...selected,o.number]

                          :selected.filter(
                            n=>n!==o.number
                          )
                      )
                    }
                  />

                  {when(o.created)}

                  {" / "}

                  {money(o.total)}

                  {" / "}

                  {o.online
                    ?"Online paid"
                    :"Cash due"}

                  <small>{o.number}</small>

                  <pre>{o.details}</pre>

                </label>

              ))}

              {selected.length>0&&(

                <form
                  onSubmit={e=>{

                    e.preventDefault();

                    const f=new FormData(
                      e.currentTarget
                    );

                    const v=(k:string)=>
                      String(
                        f.get(k)??""
                      ).trim();

                    try {

                      const body={

                        numbers:selected,

                        reference:v("reference"),

                        phone:v("phone"),

                        discount:paisa(
                          v("discount")
                        ),

                        vat:paisa(
                          v("vat")
                        ),

                        service:paisa(
                          v("service")
                        )
                      };

                      if(
                        confirm(
                          "Combine "+
                          selected.length+
                          " orders from the same visit at table "+
                          table+
                          "? Review the bill before collecting cash."
                        )
                      ) {

                        void send(
                          "bill",
                          body
                        );
                      }

                    } catch(err) {

                      fail(String(err));
                    }
                  }}
                >

                  <label>
                    KR reference

                    <input
                      name="reference"
                      placeholder="Optional"
                    />
                  </label>

                  <label>
                    Booking phone

                    <input
                      name="phone"
                      type="tel"
                    />
                  </label>

                  <label>
                    Discount BDT

                    <input
                      name="discount"
                      defaultValue="0"
                    />
                  </label>

                  <label>
                    VAT %

                    <input
                      name="vat"
                      defaultValue="0"
                    />
                  </label>

                  <label>
                    Service %

                    <input
                      name="service"
                      defaultValue="0"
                    />
                  </label>

                  <button disabled={!till}>
                    Create combined bill
                  </button>

                </form>

              )}

            </article>

          )}

          <h3>
            Open bills and recent receipts
          </h3>

          {data.bills.map(b=>{

            const left=b.due-b.cash;

            const receipt=[

              "KHAI-DAI / TABLE "+b.tableNo,

              b.id,

              when(b.created),

              b.state,

              b.details,

              "Food "+money(b.food),

              "Discount -"+money(b.discount),

              "VAT "+money(b.vat),

              "Service "+money(b.service),

              "Deposit -"+money(b.credit),

              "Online paid -"+money(b.online),

              "Cash required "+money(b.due),

              "Cash received "+money(b.cash),

              b.state==="VOID" ||
              b.state==="REFUNDED"

                ?"Cash returned "+money(b.cash)

                :"Balance "+money(left),

              b.reason

            ].join("\n");

            return (

              <article key={b.id}>

                <h3>

                  Table {b.tableNo}

                  {" / "}

                  {b.state}

                  {" / "}

                  {money(
                    b.state==="OPEN"?left:0
                  )}

                  {" due"}

                </h3>

                <details open={b.state==="OPEN"}>

                  <summary>
                    Itemized bill
                  </summary>

                  <pre>{receipt}</pre>

                  {data.entries
                    .filter(e=>e.bill===b.id)
                    .map(e=>(

                      <p key={e.id}>

                        {when(e.posted)}

                        {" / "}

                        {money(e.amount)}

                        {" / "}

                        {e.note}

                      </p>

                    ))}

                </details>

                {b.state==="OPEN"&&(

                  <>

                    <button
                      disabled={!till}
                      onClick={()=>
                        amount(
                          b.id+"/collect",
                          b.cash,
                          (left/100).toFixed(2)
                        )
                      }
                    >
                      Collect cash / partial
                    </button>

                    <button
                      disabled={!till}
                      onClick={()=>{

                        const n=Number(
                          prompt(
                            "Number of guests still paying",
                            "2"
                          )
                        );

                        if(
                          Number.isInteger(n) &&
                          n>=2 &&
                          n<=100
                        ) {

                          const part=share(
                            left,
                            n
                          );

                          if(
                            confirm(
                              "Record one guest payment of "+
                              money(part)+
                              " received?"
                            )
                          ) {

                            void send(
                              b.id+"/collect",

                              {
                                expected:b.cash,

                                amount:part,

                                note:"Split / "+
                                  n+
                                  " remaining before payment"
                              }
                            );
                          }
                        }
                      }}
                    >
                      Split payment
                    </button>

                    <button
                      hidden={restricted} disabled={restricted||!till}
                      onClick={()=>reverse(b)}
                    >
                      Void bill
                    </button>

                  </>

                )}

                {b.state==="PAID"&&!b.online&&(

                  <button
                    hidden={restricted} disabled={restricted||!till}
                    onClick={()=>reverse(b)}
                  >
                    Full cash refund
                  </button>

                )}

                <button
                  onClick={()=>{

                    const w=window.open(
                      "",
                      "_blank",
                      "width=430,height=720"
                    );

                    if(!w) {

                      fail(
                        "Allow popups to print."
                      );

                      return;
                    }

                    const pre=w.document
                      .createElement("pre");

                    pre.textContent=receipt;

                    pre.style.cssText=
                      "width:70mm;white-space:pre-wrap;"+
                      "overflow-wrap:anywhere;"+
                      "font:12px/1.5 monospace";

                    w.document.body.append(pre);

                    w.print();
                  }}
                >
                  Print slip
                </button>

              </article>
            );
          })}

        </fieldset>

      )}

    </section>
  );
}
