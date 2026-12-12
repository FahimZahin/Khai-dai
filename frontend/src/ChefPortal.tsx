import ShiftControl from "./ShiftControl";
import StationBoard from "./StationBoard";
import { useCallback, useEffect, useState } from "react";
import "./ChefPortal.css";

type ChefProfile = {
  id: number;
  name: string;
  username: string;
  role: string;
};

type ChefOrder = {
  id: number;
  orderNumber: string;
  tableNumber: number | null;
  status: "ACCEPTED" | "PREPARING" | "READY" | string;
  totalPreparationWorkMinutes: number;
  customerNote: string | null;
  createdAt: string;
  assignedChefId: number | null;
  assignedChefName: string | null;
  items: {
    foodId: number;
    foodName: string;
    quantity: number;
    spiceLevel: string;
    preparationTimeMinutes: number;
    selectedAddons: { name: string; price: number | string }[];
  }[];
};

type LoginResponse = {
  token: string;
  tokenType: string;
  expiresAt: string;
  chefId: number;
  chefName: string;
  username: string;
  role: string;
};

const API = `${window.location.protocol}//${window.location.hostname}:8090`;
const TOKEN_KEY = "khaidai_chef_token";

async function responseError(response: Response): Promise<string> {
  const body = await response.text();
  if (!body) return `Request failed (${response.status})`;
  try {
    const data = JSON.parse(body);
    return data.message || data.error || `Request failed (${response.status})`;
  } catch {
    return body;
  }
}

function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Time unavailable"
    : date.toLocaleString("en-BD", { dateStyle: "medium", timeStyle: "short" });
}

export default function ChefPortal() {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) || "");
  const [profile, setProfile] = useState<ChefProfile | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [orders, setOrders] = useState<ChefOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [busyOrder, setBusyOrder] = useState("");
  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  const logout = useCallback(async () => {
    const currentToken = token;
    if (currentToken) {
      try {
        await fetch(`${API}/api/chef/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${currentToken}` },
        });
      } catch {
        // Local logout must still complete if the server is unreachable.
      }
    }
    sessionStorage.removeItem(TOKEN_KEY);
    setToken("");
    setProfile(null);
    setOrders([]);
    setPassword("");
    setError("");
  }, [token]);

  const loadProfile = useCallback(async (currentToken: string) => {
    const response = await fetch(`${API}/api/chef/auth/me`, {
      headers: { Authorization: `Bearer ${currentToken}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(await responseError(response));
    const data: ChefProfile = await response.json();
    setProfile(data);
  }, []);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const response = await fetch(`${API}/api/chef/orders`, {
        headers: authHeaders,
        cache: "no-store",
      });
      if (response.status === 401) {
        await logout();
        throw new Error("Your session expired. Please sign in again.");
      }
      if (!response.ok) throw new Error(await responseError(response));
      const data: ChefOrder[] = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid order data received.");
      setOrders(data.filter((order) => ["ACCEPTED", "PREPARING", "READY"].includes(order.status)));
      setLastUpdated(new Date());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load your orders.");
    } finally {
      setLoading(false);
    }
  }, [token, logout]);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const verify = async () => {
      try {
        await loadProfile(token);
        if (!cancelled) await loadOrders();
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
    const interval = window.setInterval(() => { void loadOrders(); }, 7000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [token, loadProfile, loadOrders]);

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginBusy(true);
    setError("");
    try {
      const response = await fetch(`${API}/api/chef/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      if (!response.ok) throw new Error(await responseError(response));
      const data: LoginResponse = await response.json();
      if (!data.token) throw new Error("The server did not return a login token.");
      sessionStorage.setItem(TOKEN_KEY, data.token);
      setToken(data.token);
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign in.");
    } finally {
      setLoginBusy(false);
    }
  };

  const updateStatus = async (order: ChefOrder, status: "PREPARING" | "READY") => {
    if (busyOrder) return;
    setBusyOrder(order.orderNumber);
    setError("");
    try {
      const response = await fetch(
        `${API}/api/chef/orders/${encodeURIComponent(order.orderNumber)}/status`,
        {
          method: "PATCH",
          headers: authHeaders,
          body: JSON.stringify({ status }),
        }
      );
      if (response.status === 401) {
        await logout();
        throw new Error("Your session expired. Please sign in again.");
      }
      if (!response.ok) throw new Error(await responseError(response));
      const updated: ChefOrder = await response.json();
      setOrders((current) => current.map((item) => item.orderNumber === updated.orderNumber ? updated : item));
      setLastUpdated(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this order.");
    } finally {
      setBusyOrder("");
    }
  };

  if (!token || !profile) {
    return (
      <main className="chef-login-page">
        <section className="chef-login-card">
          <div className="chef-brand">KHAI<span>-</span>DAI</div>
          <span className="chef-eyebrow">KITCHEN TEAM PORTAL</span>
          <h1>Chef Sign In</h1>
          <p>Sign in to view and manage your assigned kitchen orders.</p>
          <form onSubmit={handleLogin}>
            <label htmlFor="chef-username">Username</label>
            <input id="chef-username" value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required />
            <label htmlFor="chef-password">Password</label>
            <input id="chef-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required />
            {error && <div className="chef-alert" role="alert">{error}</div>}
            <button className="chef-primary" type="submit" disabled={loginBusy}>
              {loginBusy ? "Signing in..." : "Sign In"}
            </button>
          </form>
          <a href="/">Back to restaurant</a>
        </section>
      </main>
    );
  }

  const active = orders.filter((order) => order.status !== "READY");
  const ready = orders.filter((order) => order.status === "READY");

  return (
    <main className="chef-page">
      <header className="chef-header">
        <div>
          <div className="chef-brand">KHAI<span>-</span>DAI</div>
          <span className="chef-eyebrow">KITCHEN TEAM PORTAL</span>
          <h1>Welcome, {profile.name}</h1>
          <p>Your assigned orders, updated automatically.</p>
        </div>
        <div className="chef-header-actions">
          <span className="chef-user">{profile.username}</span>
          <button className="chef-secondary" onClick={() => void loadOrders()} disabled={loading}>
            {loading ? "Refreshing..." : "↻ Refresh"}
          </button>
          <button className="chef-logout" onClick={() => void logout()}>Sign Out</button>
        </div>
      </header>
      <ShiftControl role="chef" token={token} />
      <StationBoard role="chef" credential={token} />

      {error && <div className="chef-alert" role="alert">{error}</div>}

      <section className="chef-stats">
        <article><span>Assigned orders</span><strong>{orders.length}</strong></article>
        <article><span>In progress</span><strong>{active.length}</strong></article>
        <article><span>Ready for collection</span><strong>{ready.length}</strong></article>
      </section>

      <div className="chef-orders-heading">
        <div><span className="chef-eyebrow">YOUR WORK QUEUE</span><h2>Assigned Orders</h2></div>
        <small>{lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()}` : "Loading orders..."}</small>
      </div>

      {loading && orders.length === 0 ? (
        <div className="chef-empty">Loading your orders...</div>
      ) : orders.length === 0 ? (
        <div className="chef-empty"><strong>No assigned orders</strong><p>New orders assigned to you will appear here automatically.</p></div>
      ) : (
        <section className="chef-order-grid">
          {orders.map((order) => {
            const busy = busyOrder === order.orderNumber;
            return (
              <article className="chef-order-card" key={order.id}>
                <div className="chef-order-top">
                  <div><span className="chef-order-number">{order.orderNumber}</span><h3>{order.tableNumber == null ? "Takeaway - Counter pickup" : "Table "+order.tableNumber}</h3><small>{formatTime(order.createdAt)}</small></div>
                  <span className={`chef-status chef-status-${order.status.toLowerCase()}`}>{order.status.replace("_", " ")}</span>
                </div>
                <div className="chef-items">
                  {order.items.map((item, index) => (
                    <div className="chef-item" key={`${item.foodId}-${index}`}>
                      <div><strong>{item.foodName}</strong><span>× {item.quantity}</span></div>
                      <small>Spice: {item.spiceLevel} · Prep: {item.preparationTimeMinutes} min</small>
                      {(item.selectedAddons || []).length > 0 && (
                        <small>Add-ons: {item.selectedAddons.map((addon) => addon.name).join(", ")}</small>
                      )}
                    </div>
                  ))}
                </div>
                {order.customerNote && <div className="chef-note"><strong>Customer note</strong><p>{order.customerNote}</p></div>}
                <div className="chef-order-footer">
                  <span>Estimated work: <strong>{order.totalPreparationWorkMinutes} min</strong></span>
                  {order.status === "ACCEPTED" && (
                    <button className="chef-primary" disabled={busy || !!busyOrder} onClick={() => void updateStatus(order, "PREPARING")}>{busy ? "Updating..." : "Start Preparing"}</button>
                  )}
                  {order.status === "PREPARING" && (
                    <button className="chef-primary" disabled={busy || !!busyOrder} onClick={() => void updateStatus(order, "READY")}>{busy ? "Updating..." : "Mark as Ready"}</button>
                  )}
                  {order.status === "READY" && <span className="chef-ready-note">Waiting for waiter collection</span>}
                </div>
              </article>
            );
          })}
        </section>
      )}
      <footer className="chef-footer">Khai-Dai Restaurant Management System · Chef Portal</footer>
    </main>
  );
}