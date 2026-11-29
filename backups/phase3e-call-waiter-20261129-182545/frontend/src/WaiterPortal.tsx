import { useCallback, useEffect, useState } from "react";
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

type Order = {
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
  const [tab, setTab] = useState<"queue" | "history">("queue");
  const [busy, setBusy] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lastUpdated, setLastUpdated] = useState("");

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "Content-Type": "application/json",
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
    setPassword("");
  }, [token]);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [queueResponse, historyResponse] = await Promise.all([
        fetch(`${API}/api/waiter/orders`, {
          headers,
          cache: "no-store",
        }),
        fetch(`${API}/api/waiter/orders/history`, {
          headers,
          cache: "no-store",
        }),
      ]);

      if (queueResponse.status === 401 || historyResponse.status === 401) {
        await logout();
        throw new Error("Your session expired. Please sign in again.");
      }
      if (!queueResponse.ok) throw new Error(await errorMessage(queueResponse));
      if (!historyResponse.ok) throw new Error(await errorMessage(historyResponse));

      const queue: Order[] = await queueResponse.json();
      const served: Order[] = await historyResponse.json();

      setOrders(Array.isArray(queue) ? queue : []);
      setHistory(Array.isArray(served) ? served : []);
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
          <button onClick={() => void logout()}>Log out</button>
        </div>
      </header>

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

      <p className="waiter-updated">
        Auto-refresh every 7 seconds · Last updated: {lastUpdated || "Loading"}
      </p>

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
              <p className="waiter-order-time">Placed at {timeLabel(order.createdAt)}</p>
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
    </main>
  );
}