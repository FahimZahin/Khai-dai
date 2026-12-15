import {useState,useEffect,useRef} from "react";
import "./Floor.css";

type Party={
    id:string;
    label:string;
    guests:number;
    minutes:number;
    joined:string;
    untilTime:string|null;
    revision:number;
    seats:number[];
};

type Desk={
    id:number;
    num:number;
    capacity:number;
    state:string;
    busy:boolean;
    nextAt:string|null;
    bookedUntil:string|null;
};

type Board={
    time:string;
    desks:Desk[];
    parties:Party[];
};

const clock=(s:string)=>
    s.slice(5,10)+" "+s.slice(11,16);

export default function Floor(
    {adminKey}:{adminKey:string}
){

    const [data,set]=useState<Board>();
    const [ids,pick]=useState<number[]>([]);
    const [error,warn]=useState("");
    const [saving,save]=useState(false);

    const seq=useRef(0);
    const lock=useRef(false);

    const url=
        location.protocol+"//"+
        location.hostname+
        ":8090/api/admin/floor";

    const headers={
        "X-Admin-Key":adminKey,
        "Content-Type":"application/json"
    };

    async function load(){

        const n=++seq.current;

        try{
            const r=await fetch(url,{headers});

            if(!r.ok) throw Error();

            const b=await r.json();

            if(n===seq.current) set(b);

        }catch{
            if(n===seq.current) set(undefined);
        }
    }

    useEffect(()=>{

        void load();

        const timer=setInterval(()=>{
            if(!lock.current) void load();
        },10000);

        return ()=>{
            clearInterval(timer);
            seq.current++;
        };

    },[adminKey]);

    async function send(
        op:string,
        p?:Party,
        form?:HTMLFormElement
    ){

        if(lock.current) return;

        lock.current=true;
        save(true);
        warn("");
        seq.current++;

        const f=form?new FormData(form):null;

        try{

            const r=await fetch(url,{
                headers,
                method:"POST",
                body:JSON.stringify({
                    op,
                    id:p?.id,
                    revision:p?.revision ?? 0,
                    label:f?.get("label"),
                    guests:Number(f?.get("guests") ?? 0),
                    minutes:Number(f?.get("minutes") ?? 0),
                    seats:op==="seat"?ids:[]
                })
            });

            if(!r.ok){

                warn(
                    "Action declined ("+r.status+
                    "). Check capacity, upcoming bookings, orders, bills and calls."
                );

            }else{

                if(op!=="join")pick([]);form?.reset();
            }

        }catch{

            warn(
                "Result unknown. Check the refreshed list before retrying."
            );

        }finally{

            await load();
            save(false);
            lock.current=false;
        }
    }

    if(!data){
        return (
            <section className="kdFloor">
                Waiting for live floor data.
                <button onClick={()=>void load()}>
                    Retry
                </button>
            </section>
        );
    }

    const chosen=data.desks.filter(
        d=>ids.includes(d.id)
    );

    return (
        <section className="kdFloor">

            <header>
                <h2>Dining floor</h2>

                Dhaka {clock(data.time)}
                {" · Updates every 10s"}
            </header>

            <form
                onSubmit={e=>{
                    e.preventDefault();
                    void send(
                        "join",
                        undefined,
                        e.currentTarget
                    );
                }}
            >

                <label>
                    Party name

                    <input
                        name="label"
                        required
                        maxLength={48}
                        pattern=".*\S.*"
                    />
                </label>

                <label>
                    Guests

                    <input
                        name="guests"
                        type="number"
                        min={1}
                        max={100}
                        defaultValue={2}
                        required
                    />
                </label>

                <label>
                    Minutes

                    <input
                        name="minutes"
                        type="number"
                        min={15}
                        max={240}
                        defaultValue={60}
                        required
                    />
                </label>

                <button disabled={saving}>
                    Add walk-in
                </button>

            </form>

            <p>
                Add a walk-in to the waiting list first. Select tables and press Seat here, or clear the selection for Auto-seat.
                Allow 10 minutes for cleaning before a booking.
            </p>

            <div className="kdMap">

                {data.desks.map(d=>{

                    const p=data.parties.find(
                        x=>x.seats.includes(d.id)
                    );

                    const state=
                        d.state!=="Open"
                            ?d.state
                            :d.bookedUntil
                            ?"Reserved"
                            :d.busy
                            ?"In service"
                            :!d.capacity
                            ?"Set capacity"
                            :"Open";

                    return (

                        <button
                            key={d.id}
                            aria-pressed={ids.includes(d.id)}
                            disabled={
                                saving ||
                                d.busy ||
                                !d.capacity ||
                                (!p && state!=="Open")
                            }
                            onClick={()=>
                                pick(
                                    ids.includes(d.id)
                                        ?ids.filter(x=>x!==d.id)
                                        :[...ids,d.id]
                                )
                            }
                        >

                            <b>
                                Table {d.num}
                                {" · "}
                                {d.capacity||"?"} seats
                            </b>

                            <strong>
                                {p?.label||state}
                            </strong>

                            {d.busy &&
                                "Active order, bill or call"
                            }

                            {p?.untilTime
                                ?"Est. end "+clock(p.untilTime)
                                :d.bookedUntil
                                ?"Booked to "+clock(d.bookedUntil)
                                :d.nextAt
                                ?"Next "+clock(d.nextAt)
                                :null
                            }

                        </button>
                    );

                })}

            </div>

            <p>

                Selected {
                    chosen.map(
                        d=>"#"+d.num
                    ).join(", ")||"none"
                }

                {" · "}

                {chosen.reduce(
                    (n,d)=>n+d.capacity,0
                )} seats

                <button onClick={()=>pick([])}>
                    Clear
                </button>

            </p>

            {error && (
                <p role="alert">
                    {error}
                </p>
            )}

            {[false,true].map(seated=>{

                const list=data.parties.filter(
                    p=>!!p.seats.length===seated
                );

                return (

                    <div key={String(seated)}>

                        <h3>
                            {seated
                                ?"Seated walk-ins"
                                :"Waiting list"
                            }

                            {" · "}

                            {list.length}
                        </h3>

                        {list.map(p=>(

                            <article key={p.id}>

                                <span>

                                    <b>
                                        {p.label}
                                        {" · "}
                                        {p.guests} guests
                                    </b>

                                    <br/>

                                    {p.untilTime
                                        ?"Tables "+
                                            data.desks.filter(
                                                d=>p.seats.includes(d.id)
                                            ).map(
                                                d=>d.num
                                            ).join(", ")+
                                            " · Est. end "+
                                            clock(p.untilTime)
                                        :"Joined "+
                                            clock(p.joined)+
                                            " · "+
                                            p.minutes+
                                            " min visit"
                                    }

                                </span>

                                <button
                                    disabled={
                                        saving ||
                                        (seated&&!ids.length)
                                    }
                                    onClick={()=>
                                        void send("seat",p)
                                    }
                                >
                                    {seated
                                        ?"Move to selection"
                                        :ids.length
                                        ?"Seat here"
                                        :"Auto-seat"
                                    }
                                </button>

                                <button
                                    disabled={saving}
                                    onClick={()=>{

                                        if(confirm(
                                            (
                                                seated
                                                    ?"Release tables for cleaning for "
                                                    :"Remove "
                                            )+
                                            p.label+"?"
                                        )){

                                            void send(
                                                seated
                                                    ?"finish"
                                                    :"cancel",
                                                p
                                            );
                                        }
                                    }}
                                >
                                    {seated
                                        ?"Finish visit"
                                        :"Remove"
                                    }
                                </button>

                            </article>

                        ))}

                    </div>
                );

            })}

        </section>
    );
}
