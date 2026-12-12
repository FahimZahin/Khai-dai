import {useState} from "react";
import "./CounterSale.css";

type Extra = {
  id: string;
  name: string;
  price: number;
};

type Food = {
  id: number;
  name: string;
  price: number;
  available: boolean;
  defaultSpice: string;
  spiceOptions: string[];
  addons: Extra[];
};

type Line = {
  food: Food;
  quantity: number;
  spiceLevel: string;
  selectedAddons: Extra[];
};

type Slip = {
  orderNumber: string;
  pickupCode: string;
  totalAmount: number;
};

const cost = (line:Line) =>
  line.quantity * (
    Number(line.food.price) +
    line.selectedAddons.reduce(
      (sum,extra) => sum + Number(extra.price),
      0
    )
  );

export default function CounterSale({
  api,
  token,
  refresh
}: {
  api: string;
  token: string;
  refresh: () => Promise<void>;
}) {

  const [open,show] = useState(false);
  const [menu,foods] = useState<Food[]>([]);
  const [fee,packing] = useState<number|null>(null);
  const [lines,cart] = useState<Line[]>([]);

  const [phone,mobile] = useState("");
  const [name,guest] = useState("");
  const [note,notes] = useState("");

  const [busy,lock] = useState(false);
  const [error,warn] = useState("");
  const [slip,receipt] = useState<Slip|null>(null);
  const [uncertain,check] = useState(false);

  const number = phone.replace(/[ ()-]/g,"");

  const valid =
    /^(?:[+]88)?01[3-9][0-9]{8}$/.test(number);

  const total = Number(
    (
      lines.reduce(
        (sum,line) => sum + cost(line),
        0
      ) + (fee ?? 0)
    ).toFixed(2)
  );

  async function load() {
    show(true);
    lock(true);
    warn("");
    packing(null);

    try {

      const [a,b] = await Promise.all(
        [
          "/api/menu",
          "/api/orders/packing"
        ].map(path =>
          fetch(api + path,{
            cache:"no-store"
          })
        )
      );

      if (!a.ok || !b.ok) throw Error();

      const data:Food[] = await a.json();
      const price = await b.json();

      if (
        !Array.isArray(data) ||
        !Number.isInteger(price)
      ) {
        throw Error();
      }

      foods(data);
      packing(price);

    } catch {
      warn(
        "Unable to load menu or packing fee. Try again."
      );
    } finally {
      lock(false);
    }
  }

  async function confirmSale() {

    if (
      busy ||
      !valid ||
      !lines.length ||
      fee === null ||
      uncertain
    ) return;

    lock(true);
    warn("");

    try {

      const res = await fetch(
        api + "/api/admin/orders/counter",
        {
          method:"POST",

          headers:{
            "Content-Type":"application/json",
            "X-Admin-Key":token
          },

          body:JSON.stringify({
            name,
            phone:number,
            note,
            fee,
            total,

            items:lines.map(line => ({
              foodId:line.food.id,
              quantity:line.quantity,
              spiceLevel:line.spiceLevel,

              selectedAddons:
                line.selectedAddons.map(extra => ({
                  id:extra.id
                }))
            }))
          })
        }
      );

      if (res.status >= 500) throw Error();

      if (!res.ok) {

        const data = await res.json()
          .catch(() => ({}));

        warn(
          data.detail ||
          data.message ||
          "Order declined. Check menu, stock and phone. HTTP " +
          res.status
        );

        return;
      }

      const result = await res.json();

      if (
        !result.orderNumber ||
        !result.pickupCode
      ) {
        throw Error();
      }

      receipt(result);

      void refresh().catch(() =>
        warn(
          "Accepted. Refresh Orders to see the kitchen status."
        )
      );

    } catch {

      check(true);

      warn(
        "Confirmation uncertain. Check the pickup queue by phone before taking another order."
      );

    } finally {
      lock(false);
    }
  }

  function reset() {
    cart([]);
    mobile("");
    guest("");
    notes("");
    receipt(null);
    warn("");
    check(false);
    show(false);
  }

  if (!open) {
    return (
      <button
        className="manager-primary-button"
        onClick={load}
      >
        + New counter takeaway
      </button>
    );
  }

  if (slip) {
    return (
      <section className="walkin kd-slip">

        <strong>Khai-Dai / Counter takeaway</strong>

        <p>{slip.orderNumber}</p>

        {lines.map((line,index) => (
          <div key={index}>
            {line.quantity} x {line.food.name}
            {" / "}
            {line.spiceLevel}
            {" "}
            {line.selectedAddons.map(
              extra => extra.name
            ).join(", ")}
          </div>
        ))}

        <p>
          Packing BDT {fee} included
          {" / "}
          Cash due BDT {slip.totalAmount}
        </p>

        <p>Pickup code</p>

        <b>{slip.pickupCode}</b>

        <p>
          Accepted by kitchen queue.
          Give this code to the customer.
        </p>

        {error && (
          <p role="alert">{error}</p>
        )}

        <button onClick={() => window.print()}>
          Print pickup slip
        </button>

        <button onClick={reset}>
          Done
        </button>

      </section>
    );
  }

  return (
    <section className="walkin">

      <h2>Counter takeaway</h2>

      <fieldset disabled={busy || uncertain}>

        <div className="walk-menu">

          {menu.map(food => (
            <button
              key={food.id}
              disabled={
                !food.available ||
                lines.length >= 50
              }
              onClick={() =>
                cart([
                  ...lines,
                  {
                    food,
                    quantity:1,
                    spiceLevel:food.defaultSpice,
                    selectedAddons:[]
                  }
                ])
              }
            >
              {food.name}
              {" / "}
              {food.available
                ? "BDT " + food.price
                : "Sold out"}
            </button>
          ))}

        </div>

        {lines.map((line,index) => {

          const update = (change:Partial<Line>) =>
            cart(
              lines.map((item,k) =>
                k === index
                  ? {...item,...change}
                  : item
              )
            );

          return (
            <article key={index}>

              <strong>
                {line.food.name}
                {" / "}
                BDT {cost(line).toFixed(2)}
              </strong>

              <button
                disabled={line.quantity <= 1}
                onClick={() =>
                  update({
                    quantity:line.quantity - 1
                  })
                }
              >
                -
              </button>

              {line.quantity}

              <button
                disabled={line.quantity >= 50}
                onClick={() =>
                  update({
                    quantity:line.quantity + 1
                  })
                }
              >
                +
              </button>

              <select
                aria-label="Spice"
                value={line.spiceLevel}
                onChange={e =>
                  update({
                    spiceLevel:e.target.value
                  })
                }
              >
                {line.food.spiceOptions.map(level => (
                  <option key={level}>
                    {level}
                  </option>
                ))}
              </select>

              <button
                onClick={() =>
                  cart(
                    lines.filter(
                      (_,k) => k !== index
                    )
                  )
                }
              >
                Remove
              </button>

              {line.food.addons.map(extra => (
                <label key={extra.id}>

                  <input
                    type="checkbox"
                    checked={
                      line.selectedAddons.includes(extra)
                    }
                    onChange={e =>
                      update({
                        selectedAddons:e.target.checked
                          ? [
                              ...line.selectedAddons,
                              extra
                            ]
                          : line.selectedAddons.filter(
                              item => item !== extra
                            )
                      })
                    }
                  />

                  {extra.name} +{extra.price}

                </label>
              ))}

            </article>
          );
        })}

        {lines.length > 0 && (
          <>

            <div className="walk-menu">

              <label>
                Kitchen note

                <input
                  maxLength={500}
                  value={note}
                  placeholder="Special instructions"
                  onChange={e =>
                    notes(e.target.value)
                  }
                />
              </label>

              <label>
                Name (optional)

                <input
                  maxLength={80}
                  value={name}
                  placeholder="Customer name"
                  onChange={e =>
                    guest(e.target.value)
                  }
                />
              </label>

              <label>
                Customer phone (required)

                <input
                  type="tel"
                  required
                  placeholder="01XXXXXXXXX"
                  value={phone}
                  onChange={e =>
                    mobile(e.target.value)
                  }
                />
              </label>

            </div>

            {phone && !valid && (
              <p>
                Enter a valid Bangladesh mobile number.
              </p>
            )}

            <p>
              Packing BDT {fee}
              {" / "}
              Cash due BDT {total.toFixed(2)}
            </p>

            <button
              className="walk-send"
              disabled={!valid || fee === null}
              onClick={confirmSale}
            >
              Confirm and send to kitchen
            </button>

          </>
        )}

      </fieldset>

      {error && (
        <p role="alert">{error}</p>
      )}

      {fee === null && !busy && (
        <button onClick={load}>
          Retry
        </button>
      )}

      <button
        disabled={busy}
        onClick={reset}
      >
        Discard draft
      </button>

    </section>
  );
}
