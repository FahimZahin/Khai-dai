import { useEffect, useState } from "react";
import "./MenuStudio.css";

const spices = [
  "Not Spicy",
  "Mild",
  "Medium",
  "Hot",
];

type Extra = {
  id: string;
  name: string;
  price: number;
};

const blank = {
  id: 0,
  name: "",
  category: "",
  description: "",
  price: 0,
  time: 15,
  defaultSpice: "Medium",
  spiceOptions: spices,
  ingredients: [] as string[],
  allergens: [] as string[],
  image: "",
  addons: [] as Extra[],
  available: true,
};

type Row = {
  rev: number;
  item: typeof blank;
};

export default function MenuStudio({
  api,
  adminKey,
}: {
  api: string;
  adminKey: string;
}) {

  const [rows, setRows] = useState<Row[]>([]);

  const [draft, set] = useState<Row>({
    rev: 0,
    item: blank,
  });

  const [msg, say] = useState("");

  const [busy, lock] = useState(false);

  const url = api + "/api/admin/menu/studio";

  const m = draft.item;

  function change(p: Partial<typeof blank>) {
    set(old => ({
      ...old,
      item: {
        ...old.item,
        ...p,
      },
    }));
  }

  useEffect(() => {

    const c = new AbortController();

    fetch(url, {
      headers: {
        "X-Admin-Key": adminKey,
      },
      signal: c.signal,
      cache: "no-store",
    })
      .then(r => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(setRows)
      .catch(() => {
        if (!c.signal.aborted) {
          say("Menu unavailable. Refresh the page.");
        }
      });

    return () => c.abort();

  }, [adminKey, url]);

  async function publish() {

    if (
      busy ||
      !window.confirm(
        (m.id === 0
          ? "New dishes go live immediately without a stock recipe. Configure the recipe before taking orders. "
          : "") +
        "Publish " + m.name + " at BDT " + m.price + "?"
      )
    ) return;

    lock(true);

    try {

      const r = await fetch(url, {
        method: "POST",
        headers: {
          "X-Admin-Key": adminKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(draft),
      });

      if (!r.ok) {

        say(
          r.status === 409
            ? "Another manager edited this dish. Reload before editing."
            : "Check all fields and access rights. HTTP " + r.status
        );

        return;
      }

      const row: Row = await r.json();

      set(row);

      window.dispatchEvent(
        new Event("kd-menu-saved")
      );

      setRows(old => [
        ...old.filter(x => x.item.id !== row.item.id),
        row,
      ]);

      say(
        "Published. Check Menu stock review and Dish availability below."
      );

    } catch {

      say(
        "Publication status unknown. Reload before retrying."
      );

    } finally {

      lock(false);
    }
  }

  return (
    <details className="kdStudio">

      <summary>Menu studio</summary>

      <p>
        Publish to the customer menu and counter.
        Set stock recipes separately below.
      </p>

      <form
        onSubmit={e => {
          e.preventDefault();
          void publish();
        }}
      >
        <fieldset disabled={busy || !rows.length}>

          <label>
            Dish

            <select
              value={m.id}
              onChange={e => {

                set(
                  rows.find(
                    x => x.item.id === Number(e.target.value)
                  ) ?? {
                    rev: 0,
                    item: blank,
                  }
                );

                say("");
              }}
            >
              <option value={0}>
                + New dish
              </option>

              {rows.map(x => (
                <option
                  key={x.item.id}
                  value={x.item.id}
                >
                  {x.item.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            Name

            <input
              required
              maxLength={80}
              value={m.name}
              onChange={e => change({
                name: e.target.value,
              })}
            />
          </label>

          <label>
            Category

            <input
              required
              list="kdCategories"
              maxLength={40}
              value={m.category}
              onChange={e => change({
                category: e.target.value,
              })}
            />
          </label>

          <datalist id="kdCategories">
            {[
              ...new Set(
                rows.map(x => x.item.category)
              )
            ].map(c => (
              <option key={c}>{c}</option>
            ))}
          </datalist>

          <label>
            Price (BDT)

            <input
              required
              type="number"
              min=".01"
              max="100000"
              step=".01"
              value={m.price || ""}
              onChange={e => change({
                price: Number(e.target.value),
              })}
            />
          </label>

          <label>
            Prep minutes

            <input
              required
              type="number"
              min="1"
              max="240"
              value={m.time || ""}
              onChange={e => change({
                time: Number(e.target.value),
              })}
            />
          </label>

          <label>
            Default spice

            <select
              value={m.defaultSpice}
              onChange={e => change({
                defaultSpice: e.target.value,
              })}
            >
              {m.spiceOptions.map(s => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>

          <label>
            <input
              type="checkbox"
              checked={m.spiceOptions.length === 1}
              onChange={e => change({
                spiceOptions: e.target.checked
                  ? [spices[0]]
                  : spices,
                defaultSpice: spices[0],
              })}
            />

            {" "}Non-spicy only
          </label>

          <label>
            Description

            <textarea
              required
              maxLength={500}
              value={m.description}
              onChange={e => change({
                description: e.target.value,
              })}
            />
          </label>

          {(["ingredients", "allergens"] as const).map(k => (

            <label key={k}>

              {k} (one per line)

              <textarea
                required
                value={m[k].join("\n")}
                onChange={e => change({
                  [k]: e.target.value.split("\n"),
                })}
              />

            </label>
          ))}

          <label>
            Image URL

            <input
              placeholder="https://"
              value={
                m.image.startsWith("data:")
                  ? ""
                  : m.image
              }
              onChange={e => change({
                image: e.target.value,
              })}
            />
          </label>

          <label>
            Or upload up to 290 KB

            <input
              key={m.id}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={e => {

                const f = e.target.files?.[0];

                if (!f) return;

                if (f.size > 290000) {

                  say("Choose an image under 290 KB.");

                  e.target.value = "";

                  return;
                }

                const reader = new FileReader();

                lock(true);

                reader.onload = () => {

                  change({
                    image: String(reader.result),
                  });

                  say("");
                };

                reader.onerror = () => {
                  say("Image read failed.");
                };

                reader.onloadend = () => {
                  lock(false);
                };

                reader.readAsDataURL(f);
              }}
            />
          </label>

          {m.image && (
            <img
              alt="Dish preview"
              src={m.image}
            />
          )}

          <strong>Add-ons</strong>

          {m.addons.map((a, i) => (

            <div key={a.id}>

              <input
                required
                aria-label="Extra name"
                maxLength={60}
                value={a.name}
                onChange={e => change({
                  addons: m.addons.map(x =>
                    x === a
                      ? {
                          ...a,
                          name: e.target.value,
                        }
                      : x
                  ),
                })}
              />

              <input
                required
                aria-label="Extra BDT"
                type="number"
                min="0"
                step=".01"
                max="100000"
                value={a.price}
                onChange={e => change({
                  addons: m.addons.map(x =>
                    x === a
                      ? {
                          ...a,
                          price: Number(e.target.value),
                        }
                      : x
                  ),
                })}
              />

              <button
                type="button"
                onClick={() => change({
                  addons: m.addons.filter(
                    (_, j) => j !== i
                  ),
                })}
              >
                Remove
              </button>

            </div>
          ))}

          <button
            type="button"
            disabled={m.addons.length >= 20}
            onClick={() => change({
              addons: [
                ...m.addons,
                {
                  id: "extra-" + Date.now(),
                  name: "",
                  price: 0,
                },
              ],
            })}
          >
            + Add extra
          </button>

          <button disabled={!m.image}>
            Publish dish
          </button>

        </fieldset>

      </form>

      <p role="status">{msg}</p>

    </details>
  );
}
