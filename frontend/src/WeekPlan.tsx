import {useState} from "react";

import "./WeekPlan.css";

type Draft={

  picks:{

    person:{
      name:string;
      id:number;
      role:string;
    };

    hour:number;

    day:string;

    alternate:string;

  }[];

  warnings:string[];
};

export default function WeekPlan({

  day,

  url,

  secret,

  done

}:{

  day:string;

  url:string;

  secret:string;

  done:()=>void;

}) {

  const [limits,set]=useState({

    chefs:1,

    waiters:1,

    hours:48,

    streak:6
  });

  const [draft,show]=useState<Draft|null>(
    null
  );

  const [busy,lock]=useState(false);

  const [message,say]=useState("");

  async function run(
    approved:Draft|null
  ) {

    if(

      approved &&

      !confirm(

        "Publish "+

        approved.picks.length+

        " shifts with "+

        approved.warnings.length+

        " warnings?"
      )

    )return;

    lock(true);

    say("");

    try {

      const r=await fetch(

        url+"/preview",

        {

          method:"POST",

          headers:{

            "X-Admin-Key":secret,

            "Content-Type":"application/json"
          },

          body:JSON.stringify({

            rules:{

              day,

              ...limits
            },

            approved
          })
        }
      );

      if(!r.ok) {

        throw Error(

          r.status===409

            ?"Roster changed. Preview again."

            :r.status===400

            ?"Check date and limits."

            :"Refresh to verify the roster."
        );
      }

      const data:Draft=await r.json();

      if(approved) {

        show(null);

        say(
          data.picks.length+
          " shifts published."
        );

        done();

      } else {

        show(data);
      }

    } catch(e) {

      show(null);

      say(

        e instanceof Error

          ?e.message

          :"Check roster."
      );

      done();

    } finally {

      lock(false);
    }
  }

  const fields={

    chefs:"Chefs per shift",

    waiters:"Waiters per shift",

    hours:"Hours per rolling week",

    streak:"Consecutive days"
  };

  return (

    <details className="kd-plan">

      <summary>

        Automatic schedule / 7 days from {day}

      </summary>

      <p>

        09:00-17:00 and 15:00-23:00 Dhaka.
        Only future shifts are added.

      </p>

      <form
        onSubmit={e=>{

          e.preventDefault();

          void run(null);
        }}
      >

        {(
          Object.keys(fields) as (keyof typeof fields)[]
        ).map(k=>(

          <label key={k}>

            {fields[k]}

            <input

              type="number"

              disabled={busy}

              required

              min={

                k==="hours"

                  ?8

                  :k==="streak"

                  ?1

                  :0
              }

              max={

                k==="hours"

                  ?168

                  :k==="streak"

                  ?7

                  :20
              }

              value={limits[k]}

              onChange={e=>{

                set({

                  ...limits,

                  [k]:Number(e.target.value)
                });

                show(null);

                say("");
              }}
            />

          </label>

        ))}

        <button disabled={busy}>

          Preview week

        </button>

      </form>

      <p role="status">

        {busy
          ?"Checking roster..."
          :message}

      </p>

      {draft&&(

        <>

          <strong>

            {draft.picks.length}

            {" proposed shifts / "}

            {draft.warnings.length}

            {" warnings"}

          </strong>

          {draft.warnings.map((w,i)=>(

            <p
              key={i}
              className="kd-gap"
            >
              {w}
            </p>

          ))}

          <p>

            Alternates were available at this
            planning step. Later assignments
            may use them.

          </p>

          {draft.picks.map(p=>(

            <div
              key={p.day+"-"+p.person.id}
            >

              {p.day}

              {" / "}

              {p.hour===9
                ?"Morning"
                :"Evening"}

              {" / "}

              {p.person.role}

              {" / "}

              {p.person.name}

              {" #"}

              {p.person.id}

              <small>

                Alternate: {p.alternate}

              </small>

            </div>

          ))}

          <button

            type="button"

            disabled={
              busy ||
              !draft.picks.length
            }

            onClick={()=>
              void run(draft)
            }

          >

            Publish week

          </button>

          <button

            type="button"

            disabled={busy}

            onClick={()=>
              show(null)
            }

          >

            Discard preview

          </button>

        </>

      )}

    </details>
  );
}
