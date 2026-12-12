import { useEffect, useState } from "react";
import { planService, type Plan } from "./servicePlanning";
import "./OperationsRecords.css";

export async function managerRequest<T>(
  key: string,
  path: string,
  body?: unknown,
  signal?: AbortSignal,
): Promise<T> {
  const url = new URL("/api/admin/" + path, location.href);
  if (!import.meta.env.DEV || !path.startsWith("records/")) url.port = "8090";
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      "X-Admin-Key": key,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
    cache: "no-store",
  });
  const raw = await response.text();
  if (!response.ok) {
    let message = "Request failed (" + response.status + ").";
    try {
      const parsed = JSON.parse(raw);
      message = parsed.detail || parsed.message || message;
    } catch {
      /* Non-JSON server response. */
    }
    throw Error(message);
  }
  if (!raw && body === undefined)
    throw Error("The server returned an empty response.");
  return raw ? JSON.parse(raw) : (undefined as T);
}

type Line = { ingredientId: string; quantity: string; unitCost: string };
const number = (value: number) =>
  value.toLocaleString("en-BD", { maximumFractionDigits: 3 });
export default function OperationsPlanning({
  adminKey,
  mode,
  draft,
  openInventory,
}: {
  adminKey: string;
  mode: "sales" | "purchase" | "live";
  draft?: (lines: Line[]) => void;
  openInventory?: () => void;
}) {
  const [data, setData] = useState<Plan | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const c = new AbortController();
    let timer = 0;
    async function load() {
      try {
        const value = await managerRequest<Plan>(
          adminKey,
          "service-planning",
          undefined,
          c.signal,
        );
        if (!c.signal.aborted) {
          setData(value);
          setError("");
        }
      } catch (e) {
        if (!c.signal.aborted) setError(String(e));
      } finally {
        if (!c.signal.aborted)
          timer = window.setTimeout(load, mode === "live" ? 15000 : 60000);
      }
    }
    void load();
    return () => {
      c.abort();
      clearTimeout(timer);
    };
  }, [adminKey, mode]);
  const result = data ? planService(data) : null;
  const shortages =
    result?.stock.filter((s) =>
      mode === "live"
        ? s.committed > 0 && (!s.active || s.committed > s.onHand)
        : s.active && s.buy > 0,
    ) ?? [];
  return (
    <section className="ops-record">
      <h3>
        {mode === "sales"
          ? "Dish demand and margin"
          : mode === "live"
            ? "Stock pressure on open orders"
            : "Suggested purchase quantities"}
      </h3>
      {error ? (
        <p role="alert">{error}</p>
      ) : !result ? (
        <p>Loading stock and order history…</p>
      ) : mode === "sales" ? (
        <>
          <p>
            Next seven days from completed Dhaka trading days. Gross profit per
            serving uses base menu price less ingredients at receipt-weighted
            cost. Add-ons and overhead are excluded.
          </p>
          <div className="ops-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Dish",
                    "Forecast servings",
                    "Daily forecast error",
                    "Recipe cost",
                    "Gross profit / serving",
                    "Margin",
                    "Estimated weekly gross profit",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.dishes.map((d) => (
                  <tr key={d.id}>
                    <th>{d.name}</th>
                    <td>{d.servings ?? "Insufficient history"}</td>
                    <td>{d.error === null ? "—" : number(d.error)}</td>
                    <td>
                      {d.cost === null ? "Missing cost" : "৳" + number(d.cost)}
                    </td>
                    <td>{d.margin === null ? "—" : "৳" + number(d.margin)}</td>
                    <td>
                      {d.margin === null || !d.price
                        ? "—"
                        : number((100 * d.margin) / d.price) + "%"}
                    </td>
                    <td>
                      {d.margin === null || d.servings === null
                        ? "—"
                        : "৳" + number(d.margin * d.servings)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <>
          {mode === "purchase" && (
            <p>
              Cover the greater of forecast demand and open orders, plus reorder
              stock. Outstanding PO quantities count toward supply.
            </p>
          )}
          {shortages.length === 0 ? (
            <p>
              {mode === "live"
                ? "Current stock covers recorded recipes for open orders."
                : "No purchase quantities suggested."}
            </p>
          ) : (
            <ul>
              {shortages.map((s) => (
                <li key={s.id}>
                  <strong>{s.name}</strong> ·{" "}
                  {mode === "live"
                    ? number(s.committed) +
                      " needed, " +
                      number(s.onHand) +
                      " on hand" +
                      (s.active ? "" : " (inactive)")
                    : number(s.buy) +
                      " to buy, " +
                      number(s.incoming) +
                      " incoming"}{" "}
                  {s.unit}
                </li>
              ))}
            </ul>
          )}
          {mode === "live" && (
            <button type="button" onClick={openInventory}>
              Open inventory
            </button>
          )}
          {draft && shortages.length > 0 && (
            <button
              type="button"
              onClick={() =>
                draft(
                  shortages.map((s) => ({
                    ingredientId: String(s.id),
                    quantity: String(s.buy),
                    unitCost: s.cost === null ? "" : s.cost.toFixed(2),
                  })),
                )
              }
            >
              Add shortages to PO draft
            </button>
          )}
        </>
      )}
    </section>
  );
}
