import { useEffect, useState } from "react";
import "./OperationsRecords.css";

type Row = {
  number: number;
  job: string | null;
  waiter: string | null;
  since: string | null;
};

export default function TableCleaning({
  role,
  credential
}: {
  role: "admin" | "waiter";
  credential: string;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState("");
  const [loaded,setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [version, refresh] = useState(0);

  const url = new URL(
    "/api/" + role + "/cleaning",
    location.href
  );

  url.port = "8090";

  const endpoint = url.href;
  const admin = role === "admin";

  const header = admin
    ? "X-Admin-Key"
    : "Authorization";

  const value = admin
    ? credential
    : "Bearer " + credential;

  useEffect(() => {
    const controller = new AbortController();
    let timer = 0;

    async function load() {
      try {
        const response = await fetch(endpoint, {
          headers: { [header]: value },
          signal: controller.signal,
          cache: "no-store"
        });

        if (!response.ok) {
          throw Error("HTTP " + response.status);
        }

        const list = await response.json();

        if (!Array.isArray(list)) {
          throw Error("Invalid cleaning response");
        }

        if (!controller.signal.aborted) {
          setRows(list);
          setLoaded(true);
          setOffline("");
        }
      } catch (ex) {
        if (!controller.signal.aborted) {
          setOffline(
            ex instanceof Error
              ? ex.message
              : "Connection failed"
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          timer = window.setTimeout(load, 5000);
        }
      }
    }

    void load();

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [endpoint, header, value, version]);

  async function change(row: Row) {
    if (
      !row.job &&
      !confirm("Has the party left table " + row.number + "?")
    ) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      const path = row.job
        ? row.job + "/ready"
        : String(row.number);

      const response = await fetch(
        endpoint + "/" + path,
        {
          method: "POST",
          headers: { [header]: value }
        }
      );

      if (!response.ok) {
        setError(
          response.status === 409
            ? "Table busy or assignment changed."
            : "Unable to update table."
        );
      }
    } catch {
      setError(
        "Check the connection and verify table status."
      );
    } finally {
      setBusy(false);
      refresh(v => v + 1);
    }
  }

  const pending = rows.filter(r => r.job).length;

  if (!admin && !pending && !error && !offline) {
    return null;
  }

  return (
    <section className="ops-record">
      <h3>
        Table cleaning{" "}
        {offline
          ? "(offline)"
          : loaded
            ? " / " + pending + " pending"
            : "(loading)"}
      </h3>

      {offline && (
        <p role="alert">
          {offline}. {loaded && "Showing last known tables. "}
          Retrying in 5 seconds.{" "}

          <button
            type="button"
            onClick={() => refresh(v => v + 1)}
          >
            Retry now
          </button>
        </p>
      )}

      {error && <p role="alert">{error}</p>}

      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit,minmax(min(100%,210px),1fr))",
          gap: 12
        }}
      >
        {rows.map(r => (
          <article
            key={r.number}
            style={{
              padding: 16,
              borderRadius: 12,
              background: r.job ? "#fff3df" : "#eff6ee",
              border: "1px solid #e3e4db"
            }}
          >
            <strong>Table {r.number}</strong>

            <p>
              {r.job
                ? r.waiter || "Waiting for a free waiter"
                : "No cleaning pending"}
            </p>

            {r.since && (
              <p>
                {Math.max(
                  0,
                  Math.floor(
                    (Date.now() - Date.parse(r.since)) / 60000
                  )
                )} min waiting
              </p>
            )}

            <button
              type="button"
              disabled={busy || !!offline}
              onClick={() => void change(r)}
            >
              {r.job ? "Mark ready" : "Request cleaning"}
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
