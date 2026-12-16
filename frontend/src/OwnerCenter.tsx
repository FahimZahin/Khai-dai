import {useEffect,useState,useRef} from "react";
import "./OwnerCenter.css";

type User={
    name:string;
    role:string;
    cap:number;
    enabled:boolean;
    revision:number;
    expires:number;
    permit:string|null;
};

type Board={
    backup:string;
    users:User[];
    history:{
        id:number;
        login:string;
        operation:string;
        stamp:number;
    }[];
};

const date=(t:number)=>
    new Date(t).toLocaleString(
        "en-GB",
        {timeZone:"Asia/Dhaka"}
    );

const url=
    location.protocol+"//"+
    location.hostname+
    ":8090/api/admin/owner";

export default function OwnerCenter(
    {adminKey}:{adminKey:string}
){

    const [data,set]=useState<Board>();
    const [secret,show]=useState("");
    const [err,warn]=useState("");
    const [busy,lock]=useState(false);

    const seq=useRef(0);

    const headers={
        "X-Admin-Key":adminKey,
        "Content-Type":"application/json"
    };

    async function load(){

        const n=++seq.current;

        try{

            const r=await fetch(url,{headers});

            if(!r.ok)throw Error();

            const d=await r.json();

            if(n===seq.current){
                set(d);
                warn("");
            }

        }catch{

            if(n===seq.current){
                warn(
                    "Unable to refresh. Check backend and owner access."
                );
            }
        }
    }

    useEffect(()=>{

        void load();

        return ()=>{
            seq.current++;
        };

    },[adminKey]);

    async function send(
        op:string,
        u?:User,
        form?:HTMLFormElement
    ){

        if(busy)return;

        const f=form?new FormData(form):null;

        const name=u?.name??
            String(f?.get("name")).trim();

        const bill=op==="approve"
            ?prompt(
                "Paid cash bill ID for "+
                name+
                " (one refund within 10 minutes)"
            )?.trim()
            :undefined;

        if(op==="approve"&&!bill)return;

        if(
            op!=="create" &&
            !confirm(
                op+" for "+name+
                (bill?" on bill "+bill:"")+
                "?"
            )
        )return;

        lock(true);
        warn("");
        show("");

        seq.current++;

        try{

            const r=await fetch(url,{

                headers,

                method:"POST",

                body:JSON.stringify({

                    op,
                    name,
                    bill,

                    revision:u?.revision??0,

                    cap:Number(
                        f?.get("cap")??u?.cap??0
                    ),

                    role:f?.get("role")??u?.role
                })
            });

            if(!r.ok)throw Error();

            show((await r.json()).secret);

            if(!u)form?.reset();

            await load();

        }catch{

            warn(
                "Change unconfirmed. Refresh and check account, role or bill before retrying."
            );

        }finally{

            lock(false);
        }
    }

    function editor(u?:User){

        return (

            <form
                key={u?u.name+"-"+u.revision:"new"}
                onSubmit={e=>{
                    e.preventDefault();

                    void send(
                        u?"save":"create",
                        u,
                        e.currentTarget
                    );
                }}
            >

                {u?(

                    <div>
                        <b>
                            {u.name}
                            {" · "}
                            {u.enabled?"Enabled":"Disabled"}
                        </b>

                        <small>
                            {u.expires>Date.now()
                                ?"Session until "+date(u.expires)
                                :"No current session"
                            }
                        </small>
                    </div>

                ):(

                    <label>
                        Login ID

                        <input
                            name="name"
                            pattern="[a-z][a-z0-9_\-]{1,31}"
                            required
                            placeholder="frontdesk1"
                        />
                    </label>
                )}

                <label>

                    Role

                    <select
                        name="role"
                        defaultValue={u?.role??"host"}
                    >

                        {[
                            "host",
                            "cashier",
                            "accountant",
                            "inventory",
                            "manager"
                        ].map(r=>(
                            <option key={r}>{r}</option>
                        ))}

                    </select>

                </label>

                <label>

                    Max discount %

                    <input
                        name="cap"
                        type="number"
                        min="0"
                        max="100"
                        required
                        defaultValue={u?.cap??0}
                    />

                </label>

                <button>
                    {u?"Save":"Create account"}
                </button>

                {u&&(

                    <div className="ocActions">

                        {[
                            u.enabled?"disable":"enable",
                            "reset",
                            "logout",

                            ...(u.enabled&&u.role==="manager"
                                ?["approve","revoke"]
                                :[]
                            )

                        ].map(op=>(

                            <button
                                key={op}
                                type="button"
                                onClick={()=>
                                    void send(op,u)
                                }
                            >

                                {({
                                    reset:"Reset key",
                                    logout:"Force logout",
                                    approve:"Approve refund",
                                    revoke:"Revoke refund"
                                } as Record<string,string>)[op]??op}

                            </button>
                        ))}

                        {u.permit&&(
                            <small>
                                Approved bill {u.permit}
                            </small>
                        )}

                    </div>
                )}

            </form>
        );
    }

    return (

        <details
            className="ocPanel"
            onToggle={e=>{
                if(!e.currentTarget.open)show("");
            }}
        >

            <summary>
                Owner Control Center
            </summary>

            <p>
                Web accounts only · Times in Dhaka ·
                Saving changes ends the current session.
                Refresh for current status.
            </p>

            <button
                disabled={busy}
                onClick={()=>void load()}
            >
                Refresh
            </button>

            {" "}

            {data?.backup}

            {err&&(
                <p role="alert">{err}</p>
            )}

            {secret&&(

                <div role="status">

                    Save this key now.
                    It is shown once.

                    <code>{secret}</code>

                    <button onClick={()=>show("")}>
                        Hide key
                    </button>

                </div>
            )}

            <fieldset disabled={busy||!!secret}>

                {editor()}

                <h3>
                    Accounts · {data?.users.length??"..."}
                </h3>

                {data?.users.map(editor)}

            </fieldset>

            <details>

                <summary>
                    Recent sign-ins and changes
                </summary>

                {data?.history.map(h=>(

                    <p key={h.id}>
                        {date(h.stamp)}
                        {" · "}
                        {h.login}
                        {" · "}
                        {h.operation}
                    </p>
                ))}

            </details>

        </details>
    );
}
