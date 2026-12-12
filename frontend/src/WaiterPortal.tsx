import TableCleaning from "./TableCleaning";
import ShiftControl from "./ShiftControl";
import StationBoard from "./StationBoard";
import { useCallback, useEffect, useRef, useState } from "react";
import "./WaiterPortal.css";

type Profile = {
  id?: number;
  waiterId?: number;
  name?: string;
  waiterName?: string;
  username: string;
  role: string;
};

type Addon = { name: string; price: number | string };

type ServiceRequest = {
  acknowledgedAt?:string | null;
  id: number;
  tableNumber: number;
  requestType: "CALL_WAITER" | "REQUEST_WATER" | "REQUEST_BILL" | "NEED_ASSISTANCE";
  status: "OPEN" | "COMPLETED";
  createdAt: string;
  completedAt: string | null;
};

const requestLabels: Record<ServiceRequest["requestType"], string> = {
  CALL_WAITER: "Call waiter",
  REQUEST_WATER: "Request water",
  REQUEST_BILL: "Request bill",
  NEED_ASSISTANCE: "Need assistance",
};

const requestPriorityRank: Record<ServiceRequest["requestType"], number> = {
  NEED_ASSISTANCE: 1,
  CALL_WAITER: 2,
  REQUEST_BILL: 3,
  REQUEST_WATER: 4,
};

const requestPriorityLabel: Record<ServiceRequest["requestType"], string> = {
  NEED_ASSISTANCE: "URGENT",
  CALL_WAITER: "HIGH",
  REQUEST_BILL: "MEDIUM",
  REQUEST_WATER: "NORMAL",
};

function completionLabel(start: string, end: string | null) {
  const elapsed = end ? Date.parse(end) - Date.parse(start) : NaN;
  if (!Number.isFinite(elapsed) || elapsed < 0) return "Duration unavailable";
  const minutes = Math.floor(elapsed / 60000);
  if (minutes === 0) return "Completed in under a minute";
  if (minutes < 60) return "Completed in " + minutes + " min";
  return "Completed in " + Math.floor(minutes / 60) + "h " + minutes % 60 + "m";
}

function waitingLabel(value: string) {
  const created = new Date(value).getTime();
  if (Number.isNaN(created)) return "Time unavailable";
  const minutes = Math.max(0, Math.floor((Date.now() - created) / 60000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `Waiting ${minutes} min`;
  return `Waiting ${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

type Order = {
  readySince?: string | null;
  openToAllWaiters?: boolean;
  updatedAt: string;
  id: number;
  orderNumber: string;
  tableNumber: number;
  status: string;
  totalAmount: number | string;
  totalPreparationWorkMinutes: number;
  customerNote: string | null;
  createdAt: string;
  items: {
    foodName: string;
    quantity: number;
    spiceLevel: string;
    selectedAddons: Addon[];
  }[];
};

function pickupIsShared(order: Order) {
  return order.status === "READY" && (order.openToAllWaiters ??
    (Date.now() - Date.parse(order.readySince ?? order.updatedAt) >= 120000));
}

const API = `${window.location.protocol}//${window.location.hostname}:8090`;
const TOKEN_KEY = "khaidai_waiter_token";

async function errorMessage(response: Response) {
  const body = await response.text();
  try {
    const data = JSON.parse(body);
    return data.message || data.error || `Request failed (${response.status})`;
  } catch {
    return body || `Request failed (${response.status})`;
  }
}

function timeLabel(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Time unavailable"
    : date.toLocaleTimeString("en-BD", { hour: "2-digit", minute: "2-digit" });
}

export default function WaiterPortal() {
  const [token, setToken] = useState(
    () => sessionStorage.getItem(TOKEN_KEY) || ""
  );
  const [profile, setProfile] = useState<Profile | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [history, setHistory] = useState<Order[]>([]);
  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>([]);
  const [requestHistory, setRequestHistory] = useState<ServiceRequest[]>([]);
  const [busyRequest, setBusyRequest] = useState<number | null>(null);
  const [tab, setTab] = useState<"queue" | "history">("queue");
  const [busy, setBusy] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");
  const [notificationMessage, setNotificationMessage] = useState("");
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const seenRequestIdsRef = useRef<Set<number> | null>(null);
  const seenReadyOrderIdsRef = useRef<Set<number> | null>(null);
  const audioEnabledRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  const playNotificationSound = useCallback(() => {
    if (!audioEnabledRef.current) return;
    try {
      const AudioContextClass = window.AudioContext;
      const context = audioContextRef.current || new AudioContextClass();
      audioContextRef.current = context;
      if (context.state === "suspended") void context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(880, context.currentTime);
      oscillator.frequency.setValueAtTime(660, context.currentTime + 0.16);
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.18, context.currentTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.42);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + 0.45);
    } catch {
      // Audio may be unavailable or blocked by browser settings.
    }
  }, []);
  const enableAlerts = async () => {
    audioEnabledRef.current = true;
    try {
      const AudioContextClass = window.AudioContext;
      const context = audioContextRef.current || new AudioContextClass();
      audioContextRef.current = context;
      await context.resume();
      setAlertsEnabled(true);
      playNotificationSound();
    } catch {
      setAlertsEnabled(true);
    }
    if ("Notification" in window && Notification.permission === "default") {
      try { await Notification.requestPermission(); } catch { /* optional */ }
    }
  };
  const logout = useCallback(async () => {
    if (token) {
      try {
        await fetch(`${API}/api/waiter/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Always complete local logout.
      }
    }
    sessionStorage.removeItem(TOKEN_KEY);
    setToken("");
    setProfile(null);
    setOrders([]);
    setHistory([]);
    setServiceRequests([]);
    setRequestHistory([]);
    setPassword("");
  }, [token]);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [queueResponse, historyResponse, requestsResponse, requestHistoryResponse] = await Promise.all([
        fetch(`${API}/api/waiter/orders`, { headers, cache: "no-store" }),
        fetch(`${API}/api/waiter/orders/history`, { headers, cache: "no-store" }),
        fetch(`${API}/api/waiter/requests`, { headers, cache: "no-store" }),
        fetch(`${API}/api/waiter/requests/history`, { headers, cache: "no-store" }),
      ]);

      if (queueResponse.status === 401 || historyResponse.status === 401) {
        await logout();
        throw new Error("Your session expired. Please sign in again.");
      }
      if (!queueResponse.ok) throw new Error(await errorMessage(queueResponse));
      if (!historyResponse.ok) throw new Error(await errorMessage(historyResponse));
      if (requestsResponse.status === 401 || requestHistoryResponse.status === 401) {
        await logout();
        throw new Error("Your session expired. Please sign in again.");
      }
      if (!requestsResponse.ok) throw new Error(await errorMessage(requestsResponse));
      if (!requestHistoryResponse.ok) throw new Error(await errorMessage(requestHistoryResponse));
      const queue: Order[] = await queueResponse.json();
      const served: Order[] = await historyResponse.json();
      const activeRequests: ServiceRequest[] = await requestsResponse.json();
      const completedRequests: ServiceRequest[] = await requestHistoryResponse.json();
      const safeQueue = Array.isArray(queue) ? queue : [];
      const safeRequests = Array.isArray(activeRequests) ? activeRequests : [];
      const readyIds = new Set(safeQueue.filter(order => order.status === "READY").map(order => order.id));
      const requestIds = new Set(safeRequests.map(request => request.id));
      const newRequests = safeRequests.filter(request => !request.acknowledgedAt &&
        (!seenRequestIdsRef.current?.has(request.id) || Date.now()-Date.parse(request.createdAt)>=120000));
      const newReadyOrders = safeQueue.filter(order => order.status === "READY" &&
        (!seenReadyOrderIdsRef.current?.has(order.id) ||
          pickupIsShared(order)));
      seenRequestIdsRef.current = requestIds;
      seenReadyOrderIdsRef.current = readyIds;
      if (newRequests.length || newReadyOrders.length) {
        const messages = [
          ...newRequests.map(request => `Service requested at Table ${request.tableNumber} — ${requestLabels[request.requestType]}`),
          ...newReadyOrders.map(order => `Order ${order.orderNumber} is ready for Table ${order.tableNumber}: ${pickupIsShared(order) ? "any waiter can deliver" : "assigned to you"}`)
        ];
        const summary = messages.slice(0, 3).join(" • ") + (messages.length > 3 ? ` • +${messages.length - 3} more` : "");
        setNotificationMessage(summary);
        playNotificationSound();
        if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
          try {
            new Notification("Khai-Dai · New service alert", {
              body: summary,
              tag: `khaidai-${Date.now()}`
            });
          } catch { /* browser notification unavailable */ }
        }
        if (typeof navigator.vibrate === "function") navigator.vibrate([180, 80, 180]);
      }
      if (!safeQueue.length && !safeRequests.length) setNotificationMessage("");
      setOrders(safeQueue);
      setHistory(Array.isArray(served) ? served : []);
      setServiceRequests(safeRequests);
      setRequestHistory(Array.isArray(completedRequests) ? completedRequests : []);
      setLastUpdated(new Date().toLocaleTimeString());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load orders.");
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    const verify = async () => {
      try {
        const response = await fetch(`${API}/api/waiter/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        if (!response.ok) throw new Error(await errorMessage(response));
        const data: Profile = await response.json();
        if (data.role !== "WAITER") throw new Error("Waiter access only.");
        if (!cancelled) {
          setProfile(data);
          await loadData();
        }
      } catch (err) {
        if (!cancelled) {
          sessionStorage.removeItem(TOKEN_KEY);
          setToken("");
          setProfile(null);
          setError(err instanceof Error ? err.message : "Please sign in again.");
        }
      }
    };

    void verify();
    const interval = window.setInterval(() => {
      if (!cancelled) void loadData();
    }, 7000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [token, loadData]);

  const login = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginBusy(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/waiter/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      const data = await response.json();
      if (data.role !== "WAITER") throw new Error("This account is not a waiter account.");
      sessionStorage.setItem(TOKEN_KEY, data.token);
      setToken(data.token);
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoginBusy(false);
    }
  };
  const completeServiceRequest = async (request: ServiceRequest, action = "complete") => {
    setBusyRequest(request.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API}/api/waiter/requests/${request.id}/${action}`, {
        method: "PATCH",
        headers,
      });
      if (!response.ok) throw new Error(await errorMessage(response));
      setNotice(`Table ${request.tableNumber}: ${requestLabels[request.requestType]} ${action === "complete" ? "completed" : "acknowledged"}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to complete request.");
    } finally {
      setBusyRequest(null);
    }
  };

  const markServed = async (order: Order) => {
    setBusy(order.orderNumber);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `${API}/api/waiter/orders/${encodeURIComponent(order.orderNumber)}/served`,
        { method: "PATCH", headers }
      );
      if (!response.ok) throw new Error(await errorMessage(response));
      setNotice(`${order.orderNumber} marked as served.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to mark served.");
    } finally {
      setBusy("");
    }
  };

  if (!token || !profile) {
    return (
      <main className="waiter-login-page">
        <form className="waiter-login-card" onSubmit={login}>
          <div className="waiter-brand">Khai<span>-</span>Dai.</div>
          <p className="waiter-eyebrow">RESTAURANT OPERATIONS</p>
          <h1>Waiter Portal</h1>
          <p className="waiter-muted">Sign in to manage table service.</p>
          {error && <div className="waiter-error" role="alert">{error}</div>}
          <label htmlFor="waiter-username">Username</label>
          <input id="waiter-username" value={username}
            onChange={e => setUsername(e.target.value)}
            autoComplete="username" required />
          <label htmlFor="waiter-password">Password</label>
          <input id="waiter-password" type="password" value={password}
            onChange={e => setPassword(e.target.value)}
            autoComplete="current-password" required />
          <button className="waiter-primary" disabled={loginBusy}>
            {loginBusy ? "Signing in..." : "Sign In"}
          </button>
          <a className="waiter-back" href="/">Back to restaurant</a>
        </form>
      </main>
    );
  }

  const visibleOrders = tab === "queue" ? orders : history;

  return (
    <main className="waiter-page">
      <header className="waiter-header">
        <div>
          <div className="waiter-brand">Khai<span>-</span>Dai.</div>
          <p className="waiter-eyebrow">SERVICE OPERATIONS</p>
        </div>
        <div className="waiter-user">
          <span>{profile.name || profile.waiterName || profile.username}</span>
          <button type="button" className="waiter-alert-enable" onClick={() => void enableAlerts()}>
            {alertsEnabled ? "🔔 Alerts enabled" : "Enable sound alerts"}
          </button>
          <button onClick={() => void logout()}>Log out</button>
        </div>
      </header>
      <ShiftControl role="waiter" token={token} />
      <TableCleaning role="waiter" credential={token} />
      <StationBoard role="waiter" credential={token} alertPickup={playNotificationSound} />

      <section className="waiter-welcome">
        <div>
          <p className="waiter-eyebrow">WAITER WORKSPACE</p>
          <h1>Ready for service?</h1>
          <p className="waiter-muted">Collect prepared orders and deliver them to the right table.</p>
        </div>
        <div className="waiter-stat">
          <strong>{orders.length}</strong>
          <span>Waiting for collection</span>
        </div>
      </section>

      {error && <div className="waiter-error" role="alert">{error}</div>}
      {notice && <div className="waiter-notice" role="status">{notice}</div>}
      {notificationMessage && (
        <div className="waiter-alert-banner" role="alert" aria-live="assertive">
          <span>🔔 {notificationMessage}</span>
          <button type="button" onClick={() => setNotificationMessage("")} aria-label="Dismiss notification">Dismiss</button>
        </div>
      )}

      <nav className="waiter-tabs">
        <button className={tab === "queue" ? "active" : ""}
          onClick={() => setTab("queue")}>
          Ready to collect <span>{orders.length}</span>
        </button>
        <button className={tab === "history" ? "active" : ""}
          onClick={() => setTab("history")}>
          Served history <span>{history.length}</span>
        </button>
        <button className="waiter-refresh" onClick={() => void loadData()}
          disabled={loading}>
          {loading ? "Refreshing..." : "↻ Refresh"}
        </button>
      </nav>
      {visibleOrders.length === 0 ? (
        <section className="waiter-empty">
          <div>{tab === "queue" ? "✓" : "▤"}</div>
          <h2>{tab === "queue" ? "All caught up!" : "No served orders yet"}</h2>
          <p>{tab === "queue"
            ? "New ready orders will appear here automatically."
            : "Completed table deliveries will appear here."}</p>
        </section>
      ) : (
        <section className="waiter-order-grid">
          {visibleOrders.map(order => (
            <article className="waiter-order-card" key={order.id}>
              <div className="waiter-order-top">
                <div>
                  <span className="waiter-eyebrow">ORDER</span>
                  <h2>{order.orderNumber}</h2>
                </div>
                <span className={order.status === "READY" ? "waiter-status ready" : "waiter-status served"}>
                  {order.status}
                </span>
              </div>
              <div className="waiter-table">
                <span>TABLE</span>
                <strong>{order.tableNumber}</strong>
              </div>
              {order.status === "READY" ? (
                <div className="waiter-pickup">
                  <strong>{pickupIsShared(order) ? "Open to all waiters" : "Assigned to you"}</strong>
                  <span>Ready since {timeLabel(order.readySince ?? order.updatedAt)}</span>
                </div>
              ) : <p className="waiter-order-time">Placed at {timeLabel(order.createdAt)}</p>}
              <div className="waiter-items">
                {order.items.map((item, index) => (
                  <div className="waiter-item" key={`${item.foodName}-${index}`}>
                    <div>
                      <strong>{item.quantity} × {item.foodName}</strong>
                      <small>{item.spiceLevel}</small>
                      {item.selectedAddons?.length > 0 &&
                        <small>Extras: {item.selectedAddons.map(a => a.name).join(", ")}</small>}
                    </div>
                  </div>
                ))}
              </div>
              {order.customerNote && (
                <div className="waiter-note">
                  <strong>Customer note</strong>
                  <p>{order.customerNote}</p>
                </div>
              )}
              {tab === "queue" && (
                <button className="waiter-primary waiter-served-button"
                  disabled={busy === order.orderNumber}
                  onClick={() => void markServed(order)}>
                  {busy === order.orderNumber ? "Updating..." : "✓ Mark as Served"}
                </button>
              )}
            </article>
          ))}
        </section>
      )}

      <section className="waiter-service-requests">
        <div className="waiter-service-requests-heading">
          <div>
            <p className="waiter-eyebrow">TABLE SERVICE</p>
            <h2>Customer requests <span>{serviceRequests.length}</span></h2>
          </div>
          <small>Auto-refreshes with your order queue</small>
        </div>
        {serviceRequests.length === 0 ? (
          <p className="waiter-service-empty">No pending customer requests.</p>
        ) : (
          <div className="waiter-service-grid">
            {[...serviceRequests].sort((a, b) => requestPriorityRank[a.requestType] - requestPriorityRank[b.requestType] || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()).map(request => (
              <article className="waiter-service-card" key={request.id}>
                <div className="waiter-service-card-top">
                  <span>TABLE {request.tableNumber}</span>
                  <time>{timeLabel(request.createdAt)}</time>
                </div>
                <h3>{requestLabels[request.requestType]}</h3>
                <div className={`waiter-request-priority priority-${requestPriorityLabel[request.requestType].toLowerCase()}`}>
                  {requestPriorityLabel[request.requestType]} PRIORITY
                </div>
                <p className="waiter-request-waiting">
                  {waitingLabel(request.createdAt)}
                </p>
                {request.acknowledgedAt ? <p>On the way · response in {Math.max(0,Math.round((Date.parse(request.acknowledgedAt)-Date.parse(request.createdAt))/1000))} sec</p> :
                  <button disabled={busyRequest === request.id} onClick={() => void completeServiceRequest(request,"acknowledge")}>On my way</button>}
                <button className="waiter-primary" disabled={busyRequest === request.id}
                  onClick={() => void completeServiceRequest(request)}>
                  {busyRequest === request.id ? "Updating..." : "✓ Mark completed"}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
      <details className="waiter-service-requests">
        <summary style={{ cursor: "pointer", fontWeight: 700 }}>
          Completed customer requests ({requestHistory.length})
        </summary>
        {requestHistory.length===0?(
          <p className="waiter-service-empty">No completed customer requests yet.</p>
        ):(
          <div className="waiter-service-grid">
            {requestHistory.map(request=>(
              <article className="waiter-service-card" key={request.id}>
                <div className="waiter-service-card-top">
                  <span>TABLE {request.tableNumber}</span>
                  <time>{request.completedAt?timeLabel(request.completedAt):timeLabel(request.createdAt)}</time>
                </div>
                <h3>{requestLabels[request.requestType]}</h3>
                <div className={`waiter-request-priority priority-${requestPriorityLabel[request.requestType].toLowerCase()}`}>
                  {requestPriorityLabel[request.requestType]} PRIORITY
                </div>
                <p className="waiter-request-waiting">
                  {request.acknowledgedAt && <span>Response time {Math.max(0, Math.round((Date.parse(request.acknowledgedAt) - Date.parse(request.createdAt)) / 1000))} sec · </span>}
                  {completionLabel(request.createdAt, request.completedAt)}
                </p>
                <span className="waiter-status served">COMPLETED</span>
              </article>
            ))}
          </div>
        )}
      </details>

      <p className="waiter-updated">
        Auto-refresh every 7 seconds · Last updated: {lastUpdated || "Loading"}
      </p>
    </main>
  );
}