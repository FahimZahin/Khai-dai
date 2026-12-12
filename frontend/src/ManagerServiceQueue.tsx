import { useCallback, useEffect, useState } from "react";
import "./ManagerServiceQueue.css";

type Request = {
  id: number;
  tableNumber: number;
  requestType: "CALL_WAITER" | "REQUEST_WATER" | "REQUEST_BILL" | "NEED_ASSISTANCE";
  status: string;
  createdAt: string;
  completedAt: string | null;
  assigned: boolean;
  acknowledgedAt?: string | null;
};

const API = `${window.location.protocol}//${window.location.hostname}:8090`;
const labels: Record<Request["requestType"], string> = {
  NEED_ASSISTANCE: "Need assistance",
  CALL_WAITER: "Call waiter",
  REQUEST_BILL: "Request bill",
  REQUEST_WATER: "Request water",
};
const priority: Record<Request["requestType"], string> = {
  NEED_ASSISTANCE: "URGENT",
  CALL_WAITER: "HIGH",
  REQUEST_BILL: "MEDIUM",
  REQUEST_WATER: "NORMAL",
};
const rank: Record<Request["requestType"], number> = {
  NEED_ASSISTANCE: 1,
  CALL_WAITER: 2,
  REQUEST_BILL: 3,
  REQUEST_WATER: 4,
};

function elapsed(value: string, now: number) {
  const created = new Date(value).getTime();
  if (!Number.isFinite(created)) return null;
  return Math.max(0, Math.floor((now - created) / 60000));
}

function duration(minutes: number | null) {
  if (minutes === null) return "Time unavailable";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

async function responseError(response: Response) {
  const body = await response.text();
  try {
    const data = JSON.parse(body);
    return data.message || data.error || `Request failed (${response.status})`;
  } catch {
    return body || `Request failed (${response.status})`;
  }
}

export default function ManagerServiceQueue({ adminKey }: { adminKey: string }) {
  const [requests, setRequests] = useState<Request[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");
  const [table, setTable] = useState("");
  const [view, setView] = useState("all");
  const [now, setNow] = useState(Date.now());

  const load = useCallback(async () => {
    try {
      const response = await fetch(`${API}/api/admin/table-requests`, {
        headers: { "X-Admin-Key": adminKey, Accept: "application/json" },
        cache: "no-store",
      });
      if (!response.ok) throw new Error(await responseError(response));
      const data: Request[] = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid queue response.");
      setRequests(data.filter(item => item.status === "OPEN"));
      setLastUpdated(new Date().toLocaleTimeString());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load service queue.");
    } finally {
      setLoading(false);
    }
  }, [adminKey]);

  useEffect(() => {
    void load();
    const poll = window.setInterval(() => void load(), 5000);
    const clock = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, [load]);

  const sorted = [...requests].sort((a, b) =>
    rank[a.requestType] - rank[b.requestType] ||
    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  const critical = requests.filter(r => (elapsed(r.createdAt, now) ?? 0) >= 10).length;
  const warning = requests.filter(r => {
    const age = elapsed(r.createdAt, now) ?? 0;
    return age >= 5 && age < 10;
  }).length;
  const unassigned = requests.filter(r => !r.assigned).length;

  const counts = new Map<number,number>();
  for (const r of requests) counts.set(r.tableNumber,(counts.get(r.tableNumber) ?? 0) + 1);
  const tableNumbers = [...new Set([...counts.keys(), ...(table ? [Number(table)] : [])])].sort((a,b) => a-b);
  const tableRequests = table ? sorted.filter(r => String(r.tableNumber) === table) : sorted;
  const visible = tableRequests.filter(r => view === "all" ||
    (view === "unassigned" ? !r.assigned : (elapsed(r.createdAt, now) ?? 0) >= 10));

  return (
    <main className="manager-service-queue">
      <header className="msq-header">
        <div>
          <span className="manager-eyebrow">FLOOR OPERATIONS</span>
          <h2>Live customer service queue</h2>
          <p>Open requests across all restaurant tables.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading}>
          {loading ? "Loading..." : "Refresh"}
        </button>
      </header>

      {error && <div className="msq-error" role="alert">{error}</div>}

      <section className="msq-stats">
        <article><span>Open requests</span><strong>{requests.length}</strong></article>
        <article><span>Unassigned</span><strong>{unassigned}</strong></article>
        <article><span>Waiting 5–9 min</span><strong>{warning}</strong></article>
        <article><span>Waiting 10+ min</span><strong>{critical}</strong></article>
      </section>

      <label className="msq-view">
        Table
        <select value={table} onChange={e => setTable(e.target.value)}>
          <option value="">All tables</option>
          {tableNumbers.map(n => <option key={n} value={String(n)}>
            Table {n} ({counts.get(n) ?? 0} open)
          </option>)}
        </select>
      </label>
      <label className="msq-view">
        Show requests
        <select value={view} onChange={event => setView(event.target.value)}>
          <option value="all">All open requests</option>
          <option value="unassigned">Waiting for a waiter</option>
          <option value="critical">Waiting 10+ minutes</option>
        </select>
      </label>

      <div className="msq-updated">
        Auto-refresh every 5 seconds · Last updated: {lastUpdated || "Waiting"}
      </div>

      {loading && requests.length === 0 ? (
        <p className="msq-empty">Loading service requests...</p>
      ) : sorted.length === 0 ? (
        <p className="msq-empty">No open customer requests. The queue is clear.</p>
      ) : visible.length === 0 ? (
        <p className="msq-empty">No open requests match this view.</p>
      ) : (
        <section className="msq-grid">
          {visible.map(request => {
            const age = elapsed(request.createdAt, now);
            const level = age !== null && age >= 10
              ? "critical"
              : age !== null && age >= 5 ? "warning" : "normal";
            return (
              <article className={`msq-card ${level}`} key={request.id}>
                <div className="msq-card-top">
                  <strong>TABLE {request.tableNumber}</strong>
                  <span className={`msq-priority ${priority[request.requestType].toLowerCase()}`}>
                    {priority[request.requestType]}
                  </span>
                </div>
                <h3>{labels[request.requestType]}</h3>
                <div className={`msq-age ${level}`}>
                  {duration(age)} {level === "critical" ? "· CRITICAL" : level === "warning" ? "· WARNING" : ""}
                </div>
                <div className="msq-assignment">
                  {request.acknowledgedAt ? "On the way · responded in " +
                    Math.max(0, Math.round((Date.parse(request.acknowledgedAt) - Date.parse(request.createdAt)) / 1000)) + " sec" :
                    request.assigned ? "Assigned to a waiter" : "Waiting for an available waiter"}
                </div>
                <time>{new Date(request.createdAt).toLocaleString()}</time>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}