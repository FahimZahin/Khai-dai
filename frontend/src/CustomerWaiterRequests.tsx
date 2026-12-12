import { useEffect, useState } from "react";
import "./CustomerWaiterRequests.css";

const API = `${window.location.protocol}//${window.location.hostname}:8090`;
import { tableToken } from "./menuTable";

const choices = [
  { type: "CALL_WAITER", label: "Call waiter", icon: "♧" },
  { type: "REQUEST_WATER", label: "Request water", icon: "◉" },
  { type: "REQUEST_BILL", label: "Request bill", icon: "$" },
  { type: "NEED_ASSISTANCE", label: "Need assistance", icon: "?" },
] as const;

export default function CustomerWaiterRequests() {
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [open, setOpen] = useState<{requestType:string; assigned:boolean; acknowledgedAt?:string|null}[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [syncError, setSyncError] = useState(false);

  useEffect(() => {
    if (!tableToken) return;
    const controller = new AbortController();
    let timer = 0;

    async function sync() {
      try {
        const response = await fetch(API + "/api/table-requests/open", {
          headers: {"X-Table-Token": tableToken},
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error();
        const rows = await response.json();
        if (!Array.isArray(rows)) throw new Error();
        if (!controller.signal.aborted) {
          setOpen(rows);
          setSyncError(false);
        }
      } catch {
        if (!controller.signal.aborted) setSyncError(true);
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(sync, 5000);
      }
    }

    void sync();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [refresh, tableToken]);

  if (!tableToken) return null;

  const sendRequest = async (type: string, label: string) => {
    setBusy(type);
    setNotice("");
    setError("");

    try {
      const response = await fetch(`${API}/api/table-requests`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ tableToken, requestType: type }),
      });

      const raw = await response.text();
      let data: { message?: string; error?: string; assigned?: boolean } = {};

      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        // The error response is handled below.
      }

      if (!response.ok) {
        throw new Error(
          data.message ||
          data.error ||
          raw ||
          `Request failed (${response.status})`
        );
      }

      setOpen(rows => [
        ...rows.filter(row => row.requestType !== type),
        {requestType: type, assigned: !!data.assigned},
      ]);
      setNotice(label + " request sent.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send request."
      );
    } finally {
      setRefresh(value => value + 1);
      setBusy("");
    }
  };

  return (
    <section id="table-service" className="customer-waiter-help" aria-label="Table service">
      <div className="customer-waiter-help-heading">
        <div>
          <span>TABLE SERVICE</span>
          <h2>Need anything?</h2>
          <p>Your request will be assigned automatically to an available waiter.</p>
        </div>
      </div>

      <div className="customer-waiter-help-grid">
        {choices.map((choice) => (
          <button
            key={choice.type}
            type="button"
            disabled={!!busy || open.some(row => row.requestType === choice.type)}
            onClick={() => void sendRequest(choice.type, choice.label)}
          >
            <span>{choice.icon}</span>
            {busy === choice.type ? "Sending..." : choice.label}
          </button>
        ))}
      </div>

      {syncError && (
        <p role="status">Live request status unavailable. Retrying shortly.</p>
      )}
      {open.length > 0 && (
        <section aria-label="Open table requests">
          <h3>Your table requests</h3>
          <ul>
            {open.map(row => (
              <li key={row.requestType}>
                <strong>{choices.find(choice => choice.type === row.requestType)?.label}</strong>
                {" · "}{row.acknowledgedAt ? "Waiter on the way" : row.assigned ? "Waiter assigned" : "Waiting for a waiter"}
              </li>
            ))}
          </ul>
        </section>
      )}
      {notice && (
        <p className="customer-waiter-help-success" role="status">
          {notice}
        </p>
      )}

      {error && (
        <p className="customer-waiter-help-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
