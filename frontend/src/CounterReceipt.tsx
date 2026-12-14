import {useEffect,useState} from "react";
import {QRCodeSVG} from "qrcode.react";

import "./PickupSlip.css";
import "./CounterReceipt.css";

type Ticket = {
  orderNumber: string;
  createdAt: string;
  pickupAt: string;
  status: string;
  foodSubtotal: number;
  packingFee: number;
  totalAmount: number;
  totalPreparationWorkMinutes: number;

  items: {
    quantity: number;
    foodName: string;
    spiceLevel: string;
    lineTotal: number;

    selectedAddons: {
      name: string;
      price: number;
    }[];
  }[];
};

const money = (amount:number) =>
  "BDT " + Number(amount).toFixed(2);

const stamp = (value:string) =>
  new Date(value).toLocaleString("en-GB",{
    timeZone:"Asia/Dhaka",
    day:"2-digit",
    month:"short",
    year:"numeric",
    hour:"2-digit",
    minute:"2-digit",
    hour12:true
  });

export default function CounterReceipt({
  api,
  slip,
  error,
  done
}: {
  api:string;

  slip:{
    orderNumber:string;
    pickupCode:string;
  };

  error:string;
  done:()=>void;
}) {

  const [ticket,setTicket] =
    useState<Ticket|null>(null);

  const [offline,fail] = useState(false);

  const [version,retry] = useState(0);

  const [now,tick] = useState(Date.now);

  const [feedback,say] = useState("");

  useEffect(() => {

    const controller = new AbortController();

    let timer = 0;

    async function read() {

      try {

        const response = await fetch(
          api + "/api/orders/" +
          encodeURIComponent(slip.orderNumber),
          {
            signal:controller.signal,
            cache:"no-store"
          }
        );

        if (!response.ok) {
          throw Error();
        }

        const row:Ticket = await response.json();

        if (
          row?.orderNumber !== slip.orderNumber ||
          !Array.isArray(row.items)
        ) {
          throw Error();
        }

        if (controller.signal.aborted) return;

        setTicket(row);
        fail(false);

        if (
          [
            "SERVED",
            "REJECTED",
            "CANCELLED"
          ].includes(row.status)
        ) return;

      } catch {

        if (!controller.signal.aborted) {
          fail(true);
        }
      }

      if (!controller.signal.aborted) {
        timer = window.setTimeout(read,10000);
      }
    }

    void read();

    const clock = window.setInterval(
      () => tick(Date.now()),
      1000
    );

    return () => {
      controller.abort();
      clearTimeout(timer);
      clearInterval(clock);
    };

  },[api,slip.orderNumber,version]);

  const closed = !!ticket && [
    "SERVED",
    "REJECTED",
    "CANCELLED"
  ].includes(ticket.status);

  const seconds = ticket
    ? Math.max(
        0,
        Math.ceil(
          (Date.parse(ticket.pickupAt) - now) / 1000
        )
      )
    : 0;

  return (

    <section className="kd-slip counter-paper">

      <header>

        <h2>Khai-Dai</h2>

        Counter takeaway

        <p>{slip.orderNumber}</p>

      </header>

      {ticket && (
        <>

          <div>
            Ordered (Dhaka)

            <strong>
              {stamp(ticket.createdAt)}
            </strong>
          </div>

          <div>
            Estimated minimum wait

            <strong>
              {ticket.totalPreparationWorkMinutes + 5} min
            </strong>
          </div>

          <div>
            Estimated pickup

            <strong>
              {stamp(ticket.pickupAt)}
            </strong>
          </div>

          <aside className="live-clock">

            {ticket.status === "READY"

              ? "Ready for pickup"

              : closed

                ? ticket.status === "SERVED"
                  ? "Collected"
                  : ticket.status

                : seconds

                  ? Math.floor(seconds / 60) +
                    ":" +
                    String(seconds % 60).padStart(2,"0") +
                    " until estimated pickup"

                  : "Waiting for kitchen confirmation"
            }

          </aside>

          {ticket.items.map((item,index) => (

            <div key={index}>

              <span>

                <strong>
                  {item.quantity} x {item.foodName}
                </strong>

                <small>
                  {item.spiceLevel}
                </small>

                {item.selectedAddons.map(
                  (addon,addonIndex) => (

                    <small key={addonIndex}>
                      + {addon.name}
                      {" "}
                      ({money(addon.price)} each)
                    </small>

                  )
                )}

              </span>

              <strong>
                {money(item.lineTotal)}
              </strong>

            </div>

          ))}

          <div>

            Food subtotal

            <strong>
              {money(ticket.foodSubtotal)}
            </strong>

          </div>

          <div>

            Packing

            <strong>
              {money(ticket.packingFee)}
            </strong>

          </div>

          <div className="paper-total">

            Order total

            <strong>
              {money(ticket.totalAmount)}
            </strong>

          </div>

        </>
      )}

      {!ticket && !offline && (
        <p>Loading order details...</p>
      )}

      {!closed && (

        <footer>

          <QRCodeSVG
            value={slip.pickupCode}
            size={112}
            marginSize={4}
          />

          <small>Pickup code</small>

          <b>{slip.pickupCode}</b>

          <button
            onClick={async () => {

              try {

                await navigator.clipboard.writeText(
                  slip.pickupCode
                );

                say("Copied");

              } catch {

                say(
                  "Select the code to copy manually."
                );

              }
            }}
          >
            Copy code
          </button>

          <output>{feedback}</output>

        </footer>
      )}

      {offline && (

        <p role="alert">

          Order saved. Details unavailable or outdated.

          <button
            onClick={() => retry(v => v + 1)}
          >
            Retry
          </button>

        </p>

      )}

      {error && (
        <p role="alert">{error}</p>
      )}

      <button
        disabled={!ticket || offline || closed}
        onClick={() => window.print()}
      >
        Print pickup slip
      </button>

      <button onClick={done}>
        Done
      </button>

    </section>
  );
}
