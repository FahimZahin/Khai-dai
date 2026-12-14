import { useEffect, useState } from "react";
import "./DishClock.css";

export type Timing = {
  state: string;
  started?: string | null;
  minutes?: number;
};

export function due(t: Timing) {
  const start = Date.parse(t.started ?? "");

  return t.state === "COOKING" &&
    Number.isFinite(start) &&
    t.minutes &&
    t.minutes > 0
    ? start + t.minutes * 60000
    : Infinity;
}

export function DishClock({
  ticket: t,
  now
}: {
  ticket: Timing;
  now: number;
}) {
  if (t.state === "QUEUED" && t.minutes) {
    return <small>{t.minutes} min prep target</small>;
  }

  if (t.state !== "COOKING") return null;

  const end = due(t);

  if (!Number.isFinite(end)) {
    return <small>Timer unavailable</small>;
  }

  const remaining = end - now;
  const sec = Math.ceil(Math.abs(remaining) / 1000);
  const late = remaining < 0;

  const level = late
    ? "late"
    : remaining <= 120000
    ? "soon"
    : "normal";

  const time = new Date(end).toLocaleTimeString("en-GB", {
    timeZone: "Asia/Dhaka",
    hour: "2-digit",
    minute: "2-digit"
  });

  return (
    <div className={"dish-time " + level}>
      <div>
        <b>
          {late
            ? "Overdue"
            : level === "soon"
            ? "Due soon"
            : "Remaining"}
        </b>

        <strong>
          {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
        </strong>
      </div>

      <progress
        aria-label="Prep time elapsed"
        max={t.minutes! * 60000}
        value={Math.max(0, t.minutes! * 60000 - remaining)}
      />

      <small>
        Target {time} Dhaka / {t.minutes} min
      </small>
    </div>
  );
}

type Row = {
  id: number;
  name: string;
  tickets: number;
  minutes: number;
  onTime: number;
};

export function ChefPace({
  url,
  credential
}: {
  url: string;
  credential: string;
}) {
  const [rows, set] = useState<Row[] | null>(null);
  const [error, fail] = useState(false);

  useEffect(() => {
    const c = new AbortController();
    let timer = 0;

    async function load() {
      try {
        const r = await fetch(url + "/pace", {
          headers: {
            "X-Admin-Key": credential
          },
          signal: c.signal,
          cache: "no-store"
        });

        if (!r.ok) throw Error();

        const data = await r.json();

        if (!Array.isArray(data)) throw Error();

        if (!c.signal.aborted) {
          set(data);
          fail(false);
        }
      } catch {
        if (!c.signal.aborted) fail(true);
      }

      if (!c.signal.aborted) {
        timer = window.setTimeout(load, 60000);
      }
    }

    void load();

    return () => {
      c.abort();
      clearTimeout(timer);
    };
  }, [url, credential]);

  return (
    <details className="chef-pace">
      <summary>
        Chef preparation times / Last 24 hours
      </summary>

      {error ? (
        <p role="alert">
          Report unavailable. Retrying automatically.
        </p>
      ) : !rows ? (
        <p>Loading...</p>
      ) : !rows.length ? (
        <p>No timed dishes completed yet.</p>
      ) : (
        rows.map(r => (
          <div key={r.id}>
            <strong>{r.name}</strong>
            <span>{r.tickets} tickets, {r.tickets-r.onTime} late</span>
            <span>{r.minutes.toFixed(1)} min average</span>
            <b>
              {Math.round(100 * r.onTime / r.tickets)}% on time
            </b>
          </div>
        ))
      )}
    </details>
  );
}
