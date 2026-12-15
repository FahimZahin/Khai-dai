import {useEffect,useState} from "react";
import "./Audit.css";

type Row={
    operatorName?:string|null;
    id:number;
    stamp:number;
    amount:number;
    discount:number;
    kind:string;
    drawer:string;
    billId:string|null;
    tableNo:number;
    reason:string|null;
    flag:string|null;
    reviewOf:number|null;
};

type Page={
    pending:number;
    more:boolean;
    rows:Row[];
};

const money=(n:number)=>
    "BDT "+(n/100).toFixed(2);

export default function Audit({adminKey,readOnly=false}:{adminKey:string;readOnly?:boolean}){

    const [page,set]=useState<Page>();
    const [pending,filter]=useState(false);
    const [before,cursor]=useState(0);
    const [tick,reload]=useState(0);
    const [err,warn]=useState("");
    const [busy,lock]=useState(false);

    const url=
        location.protocol+"//"+
        location.hostname+
        ":8090/api/admin/cashier/";

    useEffect(()=>{

        let live=true;

        set(undefined);

        fetch(
            url+
            "audit?pending="+pending+
            "&before="+before,
            {
                headers:{
                    "X-Admin-Key":adminKey
                }
            }
        )
        .then(r=>{

            if(!r.ok) throw Error();

            return r.json();
        })
        .then(p=>{

            if(live) set(p);
        })
        .catch(()=>{

            if(live){
                warn(
                    "Audit unavailable. Refresh to try again."
                );
            }
        });

        return ()=>{
            live=false;
        };

    },[
        tick,
        before,
        pending,
        adminKey,
        url
    ]);

    function refresh(){

        warn("");
        cursor(0);
        reload(x=>x+1);
    }

    async function review(id:number){

        const note=prompt(
            "What did you verify? Avoid personal details. Maximum 150 characters."
        )?.trim();

        if(!note) return;

        if(
            note.length>150 ||
            note.toLowerCase()==="cash"
        ){

            warn(
                "Enter a specific review note up to 150 characters."
            );

            return;
        }

        lock(true);

        try{

            const r=await fetch(
                url+"review/"+id,
                {
                    method:"POST",

                    headers:{
                        "X-Admin-Key":adminKey,
                        "Content-Type":"application/json"
                    },

                    body:JSON.stringify({note})
                }
            );

            if(r.status===403){

                warn("Only the owner can record reviews.");
                return;
            }



            if(!r.ok) throw Error();

            refresh();

        }catch{

            warn(
                "Review unconfirmed. Refresh before retrying."
            );

        }finally{

            lock(false);
        }
    }

    return (

        <section className="auditDesk">

            <header>

                <h2>Cashier activity</h2>

                <button
                    disabled={busy}
                    aria-pressed={pending}
                    onClick={()=>{
                        filter(!pending);
                        refresh();
                    }}
                >
                    {pending
                        ?"Show all"
                        :"Needs review"
                    }

                    {page&&" ("+page.pending+")"}
                </button>

                <button
                    disabled={busy}
                    onClick={refresh}
                >
                    Latest
                </button>

            </header>

            <p>
                Dhaka time · Close shows counted minus expected.
                Bill amounts exclude subsequent collections.
                Review flags are prompts to investigate.
            </p>

            {err&&(
                <p role="alert">
                    {err}
                </p>
            )}

            {!page&&!err&&"Loading ledger..."}

            {page?.rows.length===0&&
                "No matching events."
            }

            {page?.rows.map(e=>(

                <article key={e.id}>

                    <div>

                        <b>
                            #{e.id}
                            {" · "}
                            {e.kind}

                            {e.reviewOf
                                ?" for #"+e.reviewOf
                                :""
                            }
                        </b>

                        <small>

                            By {e.operatorName||"Legacy record"}
                            {" · "}
                            {new Date(e.stamp)
                                .toLocaleString(
                                    "en-GB",
                                    {
                                        timeZone:"Asia/Dhaka"
                                    }
                                )
                            }

                        </small>

                    </div>

                    <div>

                        Drawer {e.drawer}

                        {e.billId&&(

                            <small>
                                Table {e.tableNo}
                                {" · Bill "}
                                {e.billId}
                            </small>

                        )}

                        {e.reason&&(
                            <p>{e.reason}</p>
                        )}

                    </div>

                    <div>

                        {!e.reviewOf&&(
                            <b>{money(e.amount)}</b>
                        )}

                        {e.discount>0&&(

                            <small>
                                Bill discount {money(e.discount)}
                            </small>

                        )}

                        {e.flag&&(
                            <mark>{e.flag}</mark>
                        )}

                    </div>

                    {!readOnly&&pending&&(

                        <button
                            disabled={busy}
                            onClick={()=>
                                void review(e.id)
                            }
                        >
                            Record review
                        </button>

                    )}

                </article>

            ))}

            {page?.more&&(

                <button
                    disabled={busy}
                    onClick={()=>
                        cursor(
                            page.rows[page.rows.length-1].id
                        )
                    }
                >
                    Older events
                </button>

            )}

        </section>
    );
}
