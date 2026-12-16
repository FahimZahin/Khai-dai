import MenuStudio from "./MenuStudio";
import OwnerCenter from "./OwnerCenter";
import Audit from "./Audit";
import Floor from "./Floor";
import Cashier from "./Cashier";
import CounterSale from "./CounterSale";
import {pickupQueue,ageMinutes} from "./pickupQueue";
import "./pickupQueue.css";
import TableCleaning from "./TableCleaning";
import OperationsPlanning from "./OperationsPlanning";
import LiveStaffCoverage from "./LiveStaffCoverage";
import StationAttention from "./StationAttention";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";

import "./ManagerDashboard.css";
import SalesAnalytics from "./SalesAnalytics";
import InventoryManagement from "./InventoryManagement";
import RecipeManagement from "./RecipeManagement";
import MenuAvailability from "./MenuAvailability";
import PurchaseOrderManagement from "./PurchaseOrderManagement";
import KitchenDisplay from "./KitchenDisplay";
import StaffManagement from "./StaffManagement";
import { pendingQueue } from "./pendingQueue";
import ManagerServiceQueue from "./ManagerServiceQueue";
import ManagerReservations from "./ManagerReservations";

type OrderStatus =
  | "AWAITING_PAYMENT"
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "PREPARING"
  | "READY"
  | "SERVED"
  | "CANCELLED";

type ManagerOrder = {
  parcelName?: string;
  parcelPhone?: string;
  packingFee?: number;
  pickupAt?: string;
  readySince?: string;
  assignedChefId?: number | null;
  id: number;
  orderNumber: string;
  tableNumber: number | null;
  status: OrderStatus;
  totalAmount: number;
  totalPreparationWorkMinutes: number;
  customerNote: string | null;
  createdAt: string;
  updatedAt: string;
  paymentMethod: string;
  paymentStatus: string;
  transactionId: string | null;
  paymentAmount: number | string | null;
  paymentCurrency: string | null;
  paidAt: string | null;
  items: {
    kitchenState?: string | null;
    foodId: number;
    foodName: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    spiceLevel: string;
    preparationTimeMinutes: number;
    selectedAddons: {
      name: string;
      price: number;
    }[];
  }[];
};

type OrderFilter = "PICKUP" | "ALL" | OrderStatus;
type ReservationSummary = {
  id: number;
  customerName: string;
  tableNumber: number;
  partySize: number;
  reservationStart: string;
  status: string;
};

const API_BASE_URL =
  `${window.location.protocol}//${window.location.hostname}:8090`;

const POLLING_INTERVAL = 12000;

async function getErrorMessage(response: Response): Promise<string> {
  const body = await response.text();

  if (!body) {
    return `Server error: ${response.status}`;
  }

  try {
    const data = JSON.parse(body);

    return (
      data.detail || data.message ||
      data.error ||
      `Server error: ${response.status}`
    );
  } catch {
    return body;
  }
}

function formatMoney(amount: number): string {
    return `\u09F3${Number(amount).toFixed(2)}`;
}

function formatDate(date: string): string {
  return new Date(date).toLocaleString("en-BD", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getNextAction(status: OrderStatus) {
  switch (status) {
    case "PENDING":
      return {
        label: "Accept order",
        nextStatus: "ACCEPTED" as OrderStatus,
      };

    case "ACCEPTED":
      return {
        label: "Start preparing",
        nextStatus: "PREPARING" as OrderStatus,
      };

    case "PREPARING":
      return {
        label: "Mark as ready",
        nextStatus: "READY" as OrderStatus,
      };

    case "READY":
      return {
        label: "Mark as served",
        nextStatus: "SERVED" as OrderStatus,
      };

    default:
      return null;
  }
}

export default function ManagerDashboard() {
  const [account,identify]=useState({
    name:"",
    role:""
  });

  const limited=!["owner","manager"].includes(account.role);

  const [adminKeyInput, setAdminKeyInput] = useState("");
  const [adminKey, setAdminKey] = useState("");

  function endSession(){

    if(adminKey.startsWith("KDS-")){

      void fetch(
        API_BASE_URL+"/api/admin/owner/logout",
        {
          method:"POST",
          headers:{"X-Admin-Key":adminKey},
          keepalive:true
        }
      ).catch(()=>{});
    }
  }

  useEffect(()=>{

    if(!adminKey.startsWith("KDS-"))return;

    let live=true;

    const timer=setInterval(async()=>{

      try{

        const r=await fetch(
          API_BASE_URL+"/api/admin/access",
          {
            headers:{"X-Admin-Key":adminKey}
          }
        );

        if(live&&(r.status===401||r.status===403)){
          window.location.reload();
        }

      }catch{
        // Retry on the next poll.
      }

    },15000);

    return ()=>{
      live=false;
      clearInterval(timer);
    };

  },[adminKey]);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(()=>{

    if(!authenticated)return;

    let last=Date.now();

    const check=()=>{

      if(Date.now()-last>=900000){
        endSession(); window.location.reload();
      }
    };

    const touch=()=>{

      check();
      last=Date.now();
    };

    const timer=window.setInterval(
      check,
      5000
    );

    const events=[
      "pointerdown",
      "keydown",
      "wheel",
      "touchstart"
    ];

    events.forEach(e=>
      window.addEventListener(
        e,touch,true
      )
    );

    document.addEventListener(
      "visibilitychange",
      check
    );

    return ()=>{

      window.clearInterval(timer);

      events.forEach(e=>
        window.removeEventListener(
          e,touch,true
        )
      );

      document.removeEventListener(
        "visibilitychange",
        check
      );
    };

  },[authenticated,adminKey]);
  const [activeView, setActiveView] = useState<"AUDIT" | "FLOOR" | "CASHIER" | "ORDERS" | "OPERATIONS" | "KITCHEN" | "ANALYTICS" | "INVENTORY" | "RECIPES" | "PURCHASING" | "STAFF" | "SERVICE_QUEUE" | "RESERVATIONS" | "PENDING_RESERVATIONS">("ORDERS");

  const [orders, setOrders] = useState<ManagerOrder[]>([]);
  const [reservations, setReservations] = useState<ReservationSummary[]>([]);
  const [reservationError, setReservationError] = useState("");
  const knownReservationIds = useRef<Set<number> | null>(null);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [actionError, setActionError] = useState<{order: string; message: string} | null>(null);
  const [updatingOrder, setUpdatingOrder] = useState("");

  const [error, setError] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const [notificationsEnabled, setNotificationsEnabled] =
  useState(false);

const knownOrderIds = useRef<Set<number> | null>(null);

  const [filter, setFilter] = useState<OrderFilter>("ALL");

  // ==========================================
  // LOAD ORDERS
  // ==========================================

  const fetchOrders = useCallback(async (key: string) => {
    const response = await fetch(
      `${API_BASE_URL}/api/admin/orders`,
      {
        method: "GET",
        headers: {
          "X-Admin-Key": key,
        },
        cache: "no-store",
      }
    );

    if (!response.ok) {
      throw new Error(await getErrorMessage(response));
    }

    const data: ManagerOrder[] = await response.json();

if (!Array.isArray(data)) {
  throw new Error("Invalid order data received from server.");
}

// First load: remember existing orders without alerting.
if (knownOrderIds.current === null) {

  knownOrderIds.current = new Set(
    data.map((order) => order.id)
  );

} else {

  // Find newly arrived pending orders.
  const newOrders = data.filter(
    (order) =>
      order.status === "PENDING" &&
      !knownOrderIds.current!.has(order.id)
  );

  // Remember all orders to prevent duplicate notifications.
  data.forEach((order) => {
    knownOrderIds.current!.add(order.id);
  });

  // Notify manager about new orders.
  if (
    notificationsEnabled &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {

    newOrders.forEach((order) => {

      new Notification("New Khai-Dai Order!", {
        body:
          (order.tableNumber == null ? "Takeaway | " : "Table "+order.tableNumber+" | ") +
          `${order.orderNumber} | ` +
          `${formatMoney(order.totalAmount)}`,
        tag: `khaidai-order-${order.id}`,
      });

    });

  }
}

setOrders(data);
    setLastUpdated(new Date());
    setError("");
  }, [notificationsEnabled]);

  // ==========================================
  // LOAD RESERVATIONS AND DETECT NEW BOOKINGS
  // ==========================================
  const fetchReservations = useCallback(async (key: string) => {
    const response = await fetch(`${API_BASE_URL}/api/admin/reservations`, {
      method: "GET",
      headers: { "X-Admin-Key": key },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(await getErrorMessage(response));
    const data: ReservationSummary[] = await response.json();
    if (!Array.isArray(data)) throw new Error("Invalid reservation data received.");
    if (knownReservationIds.current === null) {
      knownReservationIds.current = new Set(data.map(item => item.id));
    } else {
      const newBookings = data.filter(
        item => item.status === "PENDING" &&
          !knownReservationIds.current!.has(item.id)
      );
      data.forEach(item => knownReservationIds.current!.add(item.id));
      if (notificationsEnabled && "Notification" in window &&
          Notification.permission === "granted") {
        newBookings.forEach(item => {
          new Notification("New Khai-Dai Reservation!", {
            body: `${item.customerName} | Table ${item.tableNumber} | ${item.partySize} guests`,
            tag: `khaidai-reservation-${item.id}`,
          });
        });
      }
    }
    setReservations(data);
    setReservationError("");
  }, [notificationsEnabled]);

  // ==========================================
  // ADMIN LOGIN
  // ==========================================

  const handleLogin = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    const key = adminKeyInput.trim();

    if (!key) {
      setError("Please enter your administrator key.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response=key.startsWith("KDU-")
        ?await fetch(
            API_BASE_URL+"/api/admin/owner/login",
            {
                method:"POST",
                headers:{"X-Admin-Key":key}
            }
        )
        :await fetch(
        API_BASE_URL+"/api/admin/access",
        {
          headers:{
            "X-Admin-Key":key
          }
        }
      );

      if(!response.ok){
        throw Error("Access denied or backend unavailable.");
      }

      const who=await response.json();

      if(
        ![
          "owner",
          "manager",
          "cashier",
          "accountant",
          "host",
          "inventory"
        ].includes(who.role)
      ){
        throw Error("Unknown role");
      }

      if(["owner","manager"].includes(who.role)){
        await fetchOrders(who.token??key);
      }

      identify(who);

      setAdminKey(who.token??key);
      setAuthenticated(true);
      setAdminKeyInput("");

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to access manager dashboard."
      );

    } finally {
      setLoading(false);
    }
  };

  // ==========================================
// ENABLE BROWSER NOTIFICATIONS
// ==========================================

const enableNotifications = async () => {

  if (!("Notification" in window)) {
    setError(
      "Your browser does not support notifications."
    );
    return;
  }

  if (Notification.permission === "denied") {
    setError(
      "Notifications are blocked. Allow them in your browser site settings."
    );
    return;
  }

  try {

    const permission = await Notification.requestPermission();

    if (permission === "granted") {

      setNotificationsEnabled(true);
      setError("");

    } else {

      setError(
        "Please allow browser notifications to receive new-order alerts."
      );

    }

  } catch {

    setError("Unable to enable browser notifications.");

  }
};

  // ==========================================
  // AUTOMATIC ORDER REFRESH
  // ==========================================

  useEffect(() => {
    if (limited || !authenticated || !adminKey) {
      return;
    }

    const interval = window.setInterval(() => {
      fetchOrders(adminKey).catch((err: unknown) => {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to refresh orders."
        );
      });
    }, POLLING_INTERVAL);

    return () => window.clearInterval(interval);

  }, [limited, authenticated, adminKey, fetchOrders]);

  // ==========================================
  // AUTOMATIC RESERVATION REFRESH
  // ==========================================
  useEffect(() => {
    if (limited || !authenticated || !adminKey) return;
    const refreshReservations = () => {
      fetchReservations(adminKey).catch((err: unknown) => {
        setReservationError(
          err instanceof Error ? err.message : "Unable to refresh reservations."
        );
      });
    };
    refreshReservations();
    const interval = window.setInterval(refreshReservations, POLLING_INTERVAL);
    return () => window.clearInterval(interval);
  }, [limited, authenticated, adminKey, fetchReservations]);

  // ==========================================
  // MANUAL REFRESH
  // ==========================================

  const handleRefresh = async () => {
    setRefreshing(true);

    try {
      await fetchOrders(adminKey);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to refresh orders."
      );
    } finally {
      setRefreshing(false);
    }
  };

  // ==========================================
  // UPDATE ORDER STATUS
  // ==========================================

  const updateStatus = async (
    orderNumber: string,
    status: OrderStatus
  ) => {
    let pickupCode: string | null = null;

    if (
      status === "SERVED" &&
      orders.some(
        o => o.orderNumber === orderNumber &&
             o.tableNumber === null
      )
    ) {
      if (
        "BarcodeDetector" in window &&
        window.isSecureContext &&
        confirm(
          "Scan QR using camera? Cancel for keyboard."
        )
      ) {

        const video = document.createElement("video");
        const box = document.createElement("dialog");
        const stop = document.createElement("button");

        stop.textContent = "Cancel scan";
        stop.onclick = () => box.close();

        video.style.width = "min(75vw,400px)";
        video.playsInline = true;

        box.append(video,stop);
        document.body.append(box);

        let stream:MediaStream | undefined;

        try {

          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: {
                ideal: "environment"
              }
            }
          });

          video.srcObject = stream;

          box.showModal();

          await video.play();

          const detector =
            new (window as any).BarcodeDetector({
              formats:["qr_code"]
            });

          const end = Date.now() + 30000;

          while (box.open && Date.now() < end) {

            const result = await detector.detect(video);

            if (!box.open) return;

            if (
              /^[A-F0-9]{10}$/i.test(
                result[0]?.rawValue || ""
              )
            ) {
              pickupCode = result[0].rawValue;
              break;
            }

            await new Promise(
              resolve => setTimeout(resolve,180)
            );
          }

          if (!box.open) return;

        } catch {
          alert(
            "Camera unavailable. Enter the code manually."
          );
        } finally {
          stream?.getTracks().forEach(t => t.stop());
          box.remove();
        }
      }

      if (!pickupCode) pickupCode = window.prompt(
        "Enter or scan pickup code for " +
        orderNumber +
        ". Leave blank only for legacy parcels."
      );

      if (pickupCode === null) return;
    }

    setUpdatingOrder(orderNumber);
    setActionError(null);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/orders/${encodeURIComponent(orderNumber)}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Admin-Key": adminKey,
          },
          body: JSON.stringify({
            status, pickupCode,
          }),
        }
      );

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      await fetchOrders(adminKey);

    } catch (err) {
      setActionError({order: orderNumber, message: err instanceof Error ? err.message : "Unable to update order."});

    } finally {
      setUpdatingOrder("");
    }
  };

  // ==========================================
  // CANCEL ORDER AND RESTORE INVENTORY
  // ==========================================

  const cancelOrder = async (orderNumber: string) => {

    const confirmed = window.confirm(
      "Cancel this order? If ingredients were deducted, stock will be restored automatically."
    );

    if (!confirmed) return;

    await updateStatus(orderNumber, "CANCELLED");
  };

  // ==========================================
  // MARK CASH PAYMENT AS PAID
  // ==========================================

  const markCashAsPaid = async (orderNumber: string) => {

    const confirmed = window.confirm(
      "Confirm that cash payment has been received?"
    );

    if (!confirmed) return;

    setUpdatingOrder(orderNumber);
    setActionError(null);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/api/admin/orders/${encodeURIComponent(orderNumber)}/cash-payment`,
        {
          method: "PATCH",
          headers: {
            "X-Admin-Key": adminKey,
          },
        }
      );

      if (!response.ok) {
        throw new Error(await getErrorMessage(response));
      }

      await fetchOrders(adminKey);

    } catch (err) {

      setActionError({order: orderNumber, message: err instanceof Error ? err.message : "Unable to record cash payment."});

    } finally {

      setUpdatingOrder("");

    }
  };

  // ==========================================
  // REJECT ORDER
  // ==========================================

  const rejectOrder = async (orderNumber: string) => {
    const confirmed = window.confirm(
      "Are you sure you want to reject this order?"
    );

    if (!confirmed) {
      return;
    }

    await updateStatus(orderNumber, "REJECTED");
  };

  // ==========================================
  // LOGOUT
  // ==========================================

  const logout = () => { endSession();
    setAdminKey("");
    setAdminKeyInput("");
    setAuthenticated(false);
    setActiveView("ORDERS");
    setOrders([]);
    setFilter("ALL");
    setError("");
    setLastUpdated(null);
  };

  // ==========================================
  // DASHBOARD STATISTICS
  // ==========================================

  const waiting = useMemo(() => pendingQueue(orders), [orders]);
  const pendingCount = waiting.length;
  const oldest = waiting[0];

  const preparingCount = orders.filter(
    (order) => order.status === "PREPARING"
  ).length;

  const readyCount = orders.filter(
    (order) => order.status === "READY"
  ).length;

  const reservationPendingCount = reservations.filter(
    item => item.status === "PENDING"
  ).length;
  const reservationConfirmedCount = reservations.filter(
    item => item.status === "CONFIRMED"
  ).length;

  const totalRevenue = orders
    .filter((order) => order.paymentStatus === "PAID")
    .reduce(
      (total, order) =>
        total + Number(order.paymentAmount ?? 0),
      0
    );

  // ==========================================
  // FILTER ORDERS
  // ==========================================

  const sales = orders.filter(
    o =>
      o.tableNumber === null &&
      o.status === "SERVED" &&
      o.paymentStatus === "PAID"
  );

  const late = (o:ManagerOrder) =>
    o.status === "READY" &&
    !!o.readySince &&
    ageMinutes(o.readySince) >= 15;

  const [parcelQuery,setParcelQuery] = useState("");
  const [paidOnly,setPaidOnly] = useState(false);

  const parcels = useMemo(
    () => pickupQueue(orders),
    [orders]
  );

  const counter = filter === "PICKUP";

  const filteredOrders = useMemo(() => {
    if (filter === "PICKUP") {
      return pickupQueue(
        orders,
        parcelQuery,
        paidOnly
      );
    }
    if (filter === "PENDING") return waiting;
    if (filter === "ALL") {
      return orders;
    }

    return orders.filter(
      (order) => order.status === filter
    );
  }, [orders, filter, waiting, parcelQuery, paidOnly]);

  // ==========================================
  // LOGIN SCREEN
  // ==========================================

  if (!authenticated) {
    return (
      <main className="manager-login-page">

        <section className="manager-login-card">

          <div className="manager-brand">
            KHAI<span>-</span>DAI
          </div>

          <span className="manager-eyebrow">
            RESTAURANT MANAGEMENT
          </span>

          <h1>Manager Login</h1>

          <p>
            Sign in to manage incoming restaurant orders.
          </p>

          <form onSubmit={handleLogin}>

            <label htmlFor="manager-key">
              Access key
            </label>

            <input
              id="manager-key"
              type="password"
              value={adminKeyInput}
              onChange={(event) =>
                setAdminKeyInput(event.target.value)
              }
              placeholder="Enter your access key"
              autoComplete="off"
              required
            />

            {error && (
              <div className="manager-error">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="manager-primary-button"
            >
              {loading ? "Signing in..." : "Open Dashboard"}
            </button>

          </form>

          <a href="/" className="manager-back-link">
            Back to restaurant
          </a>

        </section>

      </main>
    );
  }

  // ==========================================
  // MAIN DASHBOARD
  // ==========================================

  if(limited)return (

    <main className="manager-page">

      <header
        style={{
          display:"flex",
          justifyContent:"space-between",
          alignItems:"center",
          flexWrap:"wrap",
          gap:16,
          marginBottom:20
        }}
      >

        <h2>
          {account.name}
          {" · "}
          {account.role.toUpperCase()}
        </h2>

        <button
          className="manager-logout-button"
          onClick={logout}
        >
          Logout
        </button>

      </header>

      {account.role==="cashier"&&(
        <Cashier
          adminKey={adminKey}
          restricted
        />
      )}

      {account.role==="inventory"&&(
        <InventoryManagement
          adminKey={adminKey}
          notificationsEnabled={false}
        />
      )}

      {account.role==="host"&&(
        <Floor adminKey={adminKey}/>
      )}

      {account.role==="accountant"&&(
        <>
          <Audit
            adminKey={adminKey}
            readOnly
          />
          <SalesAnalytics
            adminKey={adminKey}
          />
        </>
      )}

    </main>
  );

  return (
    <main className="manager-page">
      {account.role==="owner"&&(
        <OwnerCenter adminKey={adminKey}/>
      )}


      <div
        style={{
          display:"flex",
          gap:16,
          alignItems:"center",
          flexWrap:"wrap",
          marginBottom:20
        }}
      >
        <strong>
          {account.name}
          {" · "}
          {account.role.toUpperCase()}
        </strong>
      </div>

      <header className="manager-header">

        <div>
          <div className="manager-brand">
            KHAI<span>-</span>DAI
          </div>

          <span className="manager-eyebrow">
            RESTAURANT MANAGEMENT
          </span>

          <h1>
            {activeView === "AUDIT" ? "Cash audit" : activeView === "FLOOR" ? "Table management" : activeView === "CASHIER" ? "Cashier" : activeView === "OPERATIONS" ? "Live Operations" : activeView === "KITCHEN" ? "Kitchen Display System" : activeView === "ANALYTICS" ? "Business Intelligence" : activeView === "INVENTORY" ? "Inventory Management" : activeView === "RECIPES" ? "Recipe Management" : activeView === "PURCHASING" ? "Supplier & Purchase Orders" : activeView === "STAFF" ? "Staff Management" : "Order Dashboard"}
          </h1>

          <p>
            {activeView === "OPERATIONS" ? "Monitor orders, reservation requests and waiter calls." : activeView === "KITCHEN" ? "Monitor live kitchen tickets and preparation." : activeView === "ANALYTICS" ? "Review revenue, payments and restaurant performance." : activeView === "INVENTORY" ? "Manage ingredients, stock and reorder levels." : activeView === "RECIPES" ? "Manage menu recipes and ingredient quantities." : activeView === "PURCHASING" ? "Manage suppliers, purchase orders and stock receipts." : "Manage customer orders and kitchen preparation."}
          </p>
        </div>

        <div className="manager-header-actions">

          <button
  onClick={enableNotifications}
  disabled={notificationsEnabled}
  className="manager-refresh-button"
>
  {notificationsEnabled ? "Alerts enabled" : "Enable alerts"}
</button>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="manager-refresh-button"
          >
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>

          <button
            type="button"
            className="manager-link-button"
            onClick={()=>setActiveView("CASHIER")}
          >
            Cashier
          </button>

          <button type="button" className="manager-link-button" onClick={()=>setActiveView("FLOOR")}>Floor plan</button>
          <button type="button" className="manager-link-button" onClick={()=>setActiveView("AUDIT")}>Cash audit</button>
          <button type="button" className="manager-link-button" aria-pressed={activeView === "OPERATIONS"}
            onClick={() => setActiveView("OPERATIONS")}>Live Operations</button>

          <button
            onClick={() => setActiveView("ORDERS")}
            className="manager-link-button"
          >
            Orders
          </button>
          <button
            onClick={() => setActiveView("RESERVATIONS")}
            className="manager-link-button"
          >
            Reservations
          </button>
          <button
            onClick={() => setActiveView("SERVICE_QUEUE")}
            className="manager-link-button"
          >
            Service Queue
          </button>

          <button
            onClick={() => setActiveView("KITCHEN")}
            className="manager-link-button"
          >
            Kitchen Display
          </button>

          <button
            onClick={() => setActiveView("ANALYTICS")}
            className="manager-link-button"
          >
            Business Intelligence
          </button>

          <button
            onClick={() => setActiveView("INVENTORY")}
            className="manager-link-button"
          >
            Inventory
          </button>

          <button
            onClick={() => setActiveView("RECIPES")}
            className="manager-link-button"
          >
            Recipes
          </button>

          <button
            onClick={() => setActiveView("PURCHASING")}
            className="manager-link-button"
          >
            Purchase Orders
          </button>

          <button
            onClick={() => setActiveView("STAFF")}
            className="manager-link-button"
          >
            Staff Management
          </button>

          <a href="/admin/qr" className="manager-link-button">
            QR Management
          </a>

          <button
            onClick={logout}
            className="manager-logout-button"
          >
            Logout
          </button>

        </div>

      </header>

      {error && (
        <div className="manager-error manager-dashboard-error">
          {error}
        </div>
      )}

      {activeView === "AUDIT" ? <Audit adminKey={adminKey} readOnly={account.role!=="owner"}/> : activeView === "FLOOR" ? <Floor adminKey={adminKey}/> : activeView === "CASHIER" ? <Cashier adminKey={adminKey}/> : activeView === "OPERATIONS" ? (
        <>
          <section className="manager-stats" aria-label="Live operations queues">
            <article className="manager-stat-card pending-stat">
              <span>Orders awaiting acceptance</span><strong>{pendingCount}</strong>
              {oldest && <small>First in queue: {oldest.tableNumber == null ? "Takeaway" : "Table "+oldest.tableNumber}
                {Number.isFinite(Date.parse(oldest.createdAt)) && lastUpdated &&
                  " · " + Math.max(0, Math.floor((lastUpdated.getTime() - Date.parse(oldest.createdAt)) / 60000)) + " min since order"}
              </small>}
              <button className="manager-link-button" onClick={() => { setFilter("PENDING"); setActiveView("ORDERS"); }}>View pending orders</button>
            </article>
            <article className="manager-stat-card preparing-stat">
              <span>In preparation</span><strong>{preparingCount}</strong>
              <button className="manager-link-button" onClick={() => setActiveView("KITCHEN")}>Open kitchen</button>
            </article>
            <article className="manager-stat-card ready-stat">
              <span>Ready to serve</span><strong>{readyCount}</strong>
              <button className="manager-link-button" onClick={() => { setFilter("READY"); setActiveView("ORDERS"); }}>View ready orders</button>
            </article>
            <article className="manager-stat-card">
              <span>Reservations awaiting confirmation</span><strong>{reservationPendingCount}</strong>
              <button className="manager-link-button" onClick={() => setActiveView("PENDING_RESERVATIONS")}>Review pending reservations</button>
            </article>
          </section>
          <TableCleaning role="admin" credential={adminKey} />
          <LiveStaffCoverage adminKey={adminKey} />
          <button className="manager-link-button" onClick={()=>setActiveView("STAFF")}>Manage staff coverage</button>
          <OperationsPlanning adminKey={adminKey} mode="live" openInventory={()=>setActiveView("INVENTORY")} />
          <StationAttention adminKey={adminKey} openKitchen={() => setActiveView("KITCHEN")} />
          <ManagerServiceQueue adminKey={adminKey} />
        </>
      ) : activeView === "RESERVATIONS" || activeView === "PENDING_RESERVATIONS" ? (
        <ManagerReservations key={activeView} adminKey={adminKey} initialFilter={activeView === "PENDING_RESERVATIONS" ? "PENDING" : "ALL"} />
      ) : activeView === "SERVICE_QUEUE" ? (
        <ManagerServiceQueue adminKey={adminKey} />
      ) : activeView === "STAFF" ? (
        <StaffManagement adminKey={adminKey} />
      ) : activeView === "KITCHEN" ? (
        <KitchenDisplay adminKey={adminKey} />
      ) : activeView === "ANALYTICS" ? (
        <SalesAnalytics adminKey={adminKey} />
      ) : activeView === "INVENTORY" ? (
        <InventoryManagement
          adminKey={adminKey}
          notificationsEnabled={notificationsEnabled}
        />
      ) : activeView === "RECIPES" ? (
        <>
          {["owner","manager"].includes(account.role) && (
            <MenuStudio
              api={API_BASE_URL}
              adminKey={adminKey}
            />
          )}
          <MenuAvailability adminKey={adminKey} />
          <RecipeManagement adminKey={adminKey} />
        </>
      ) : activeView === "PURCHASING" ? (
        <PurchaseOrderManagement adminKey={adminKey} />
      ) : (
        <>
      {/* STATISTICS */}

      <section className="manager-stats">

        <article className="manager-stat-card">
          <span>Total orders</span>
          <strong>{orders.length}</strong>
        </article>

        <article className="manager-stat-card pending-stat">
          <span>Pending orders</span>
          <strong>{pendingCount}</strong>
        </article>

        <article className="manager-stat-card preparing-stat">
          <span>Preparing</span>
          <strong>{preparingCount}</strong>
        </article>

        <article className="manager-stat-card ready-stat">
          <span>Ready to serve</span>
          <strong>{readyCount}</strong>
        </article>

        <article className="manager-stat-card revenue-stat">
          <span>Accepted order value</span>
          <strong>{formatMoney(totalRevenue)}</strong>
        </article>

      </section>

      {/* PHASE 5.3 RESERVATION OVERVIEW */}
      <section className="reservation-overview">
        <div className="reservation-overview-heading">
          <div>
            <span className="manager-eyebrow">LIVE BOOKING OVERVIEW</span>
            <h2>Table Reservations</h2>
          </div>
          <button
            className="manager-link-button"
            onClick={() => setActiveView("RESERVATIONS")}
          >
            Manage reservations →
          </button>
        </div>
        {reservationError && (
          <div className="reservation-overview-error" role="alert">
            {reservationError}
          </div>
        )}
        <div className="reservation-overview-grid">
          <article className="reservation-overview-card">
            <span>Total reservations</span>
            <strong>{reservations.length}</strong>
          </article>
          <article className="reservation-overview-card reservation-pending">
            <span>Awaiting confirmation</span>
            <strong>{reservationPendingCount}</strong>
          </article>
          <article className="reservation-overview-card reservation-confirmed">
            <span>Confirmed reservations</span>
            <strong>{reservationConfirmedCount}</strong>
          </article>
        </div>
        {reservationPendingCount > 0 && (
          <button
            className="reservation-alert-banner"
            onClick={() => setActiveView("PENDING_RESERVATIONS")}
          >
            {reservationPendingCount} reservation(s) waiting for confirmation. Review now →
          </button>
        )}
      </section>

      {/* ORDER MANAGEMENT */}

      <section className="manager-orders-section">

        <div className="manager-orders-heading">

          <div>
            <span className="manager-eyebrow">
              LIVE RESTAURANT ORDERS
            </span>

            <h2>Customer orders</h2>
          </div>

          <div className="manager-last-updated">
            {lastUpdated
              ? `Updated ${lastUpdated.toLocaleTimeString()}`
              : "Waiting for orders"}
          </div>

        </div>

        <CounterSale
          api={API_BASE_URL}
          token={adminKey}
          refresh={() => fetchOrders(adminKey)}
        />

        <section className="kd-counter" aria-label="Pickup performance"
        >

          <div>
            <strong>
              {sales.length} collected
            </strong>
            Paid takeaway orders in loaded history
          </div>

          <div>
            <strong>
              BDT {
                sales.reduce(
                  (s,o) => s + Number(o.totalAmount),
                  0
                ).toFixed(2)
              }
            </strong>

            Includes BDT {
              sales.reduce(
                (s,o) => s + (o.packingFee || 0),
                0
              )
            } packing
          </div>

          <div role="status">
            <strong>
              {parcels.filter(late).length} overdue
            </strong>
            Ready for 15+ minutes
          </div>

        </section>

        <section className="kd-counter"
          aria-label="Takeaway queue"
        >
          <div>
            <strong>Takeaway counter</strong>

            {parcels.length} active /

            {" "}

            {parcels.filter(
              o => o.status === "READY"
            ).length} ready /

            {" "}

            {parcels.filter(
              o => o.status === "READY" &&
                   o.paymentStatus !== "PAID"
            ).length} awaiting payment at pickup
          </div>

          {counter && (
            <>
              <input
                type="search"
                aria-label="Search takeaway number or phone"
                placeholder="KD number or full phone"
                value={parcelQuery}
                onChange={e =>
                  setParcelQuery(e.target.value)
                }
              />

              <label>
                <input
                  type="checkbox"
                  checked={paidOnly}
                  onChange={e =>
                    setPaidOnly(e.target.checked)
                  }
                />

                Ready and paid only
              </label>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setParcelQuery("");
              setPaidOnly(false);
              setFilter(
                counter ? "ALL" : "PICKUP"
              );
            }}
          >
            {counter
              ? "Show all orders"
              : "Open pickup queue"}
          </button>
        </section>

        {/* FILTERS */}

        <div className="manager-filters">

          {(
            [
              "ALL",
              "PENDING",
              "ACCEPTED",
              "PREPARING",
              "READY",
              "SERVED",
              "REJECTED",
              "CANCELLED",
            ] as OrderFilter[]
          ).map((status) => (

            <button
              key={status}
              className={
                filter === status
                  ? "manager-filter active"
                  : "manager-filter"
              }
              onClick={() => setFilter(status)}
            >
              {status === "ALL"
                ? "All orders"
                : status.replace("_", " ")}
            </button>

          ))}

        </div>

        {/* ORDER CARDS */}

        {filteredOrders.length === 0 ? (

          <div className="manager-empty-state">
            <span aria-hidden="true">&#127860;</span>

            <h3>{counter ? "No matching parcels" : "No orders found"}</h3>

            <p>
              {counter ? "Check your pickup filters or wait for new orders." : filter === "ALL"
                ? "New customer orders will appear here automatically."
                : `There are currently no ${filter.toLowerCase()} orders.`}
            </p>
          </div>

        ) : (

          <div className="manager-order-list">

            {filteredOrders.map((order) => {

              const nextAction = getNextAction(order.status);

              const stationManaged = order.items.some(i => i.kitchenState);
              const collection = order.tableNumber == null && order.status === "READY";
              const showKitchen = !collection && (
                stationManaged ||
                (order.status === "ACCEPTED" && order.assignedChefId == null)
              );
              const isUpdating =
                updatingOrder === order.orderNumber;

              return (

                <article
                  className="manager-order-card"
                  key={order.id}
                >

                  {/* ORDER HEADER */}

                  <div className="manager-order-top">

                    <div>
                      <span className="manager-order-number">
                        {order.orderNumber}
                      </span>

                      <h3>
                        {order.tableNumber == null ? "Takeaway - Counter pickup" : "Table "+order.tableNumber}
                      </h3>

                      <span className="manager-order-date">
                        {formatDate(order.createdAt)}

                        {order.pickupAt && (
                          <span className="kd-age">

                            {order.parcelName}
                            {" / "}
                            {order.parcelPhone}

                            <br />

                            Pickup: {formatDate(order.pickupAt)}

                            {" / "}

                            Packing BDT {order.packingFee}

                            {late(order) && (
                              <b role="alert">
                                {" / OVERDUE"}
                              </b>
                            )}

                          </span>
                        )}

                        {counter && (
                          <span className="kd-age">
                            {ageMinutes(order.createdAt)} min since order
                          </span>
                        )}
                      </span>
                    </div>

                    <span
                      className={`manager-status status-${order.status.toLowerCase()}`}
                    >
                      {order.tableNumber == null && order.status==="SERVED" ? "COLLECTED" : order.status.replace("_", " ")}
                    </span>

                  </div>

                  {/* PAYMENT DETAILS */}

                  <div className="manager-payment-panel">

                    <div className="manager-payment-heading">
                      <strong>PAYMENT DETAILS</strong>

                      <span className={`manager-payment-badge payment-status-${order.paymentStatus.toLowerCase()}`}>
                        {order.paymentStatus === "CASH_DUE"
                          ? "CASH DUE"
                          : order.paymentStatus.replace("_", " ")}
                      </span>
                    </div>

                    <div className="manager-payment-grid">

                      <div>
                        <span>Payment method</span>
                        <strong>
                          {order.paymentMethod === "SSLCOMMERZ"
                            ? "SSLCommerz"
                            : "Cash"}
                        </strong>
                      </div>

                      <div>
                        <span>Payment amount</span>
                        <strong>
                          {order.paymentAmount != null
                            ? `${formatMoney(Number(order.paymentAmount))} ${order.paymentCurrency || "BDT"}`
                            : "Not received"}
                        </strong>
                      </div>

                      <div>
                        <span>Transaction ID</span>
                        <strong>
                          {order.transactionId || "Not applicable"}
                        </strong>
                      </div>

                      <div>
                        <span>Payment date</span>
                        <strong>
                          {order.paidAt
                            ? formatDate(order.paidAt)
                            : "Not paid yet"}
                        </strong>
                      </div>

                    </div>

                    {order.paymentMethod === "CASH" &&
                      order.paymentStatus === "CASH_DUE" && (

                      <button
                        className="manager-cash-paid-button"
                        disabled={isUpdating}
                        onClick={() => markCashAsPaid(order.orderNumber)}
                      >
                        {isUpdating
                          ? "Updating..."
                          : "Mark cash as paid"}
                      </button>

                    )}

                  </div>

                  {/* ORDER ITEMS */}

                  <div className="manager-items">

                    {order.items.map((item, index) => (

                      <div
                        className="manager-item"
                        key={`${item.foodId}-${index}`}
                      >

                        <div className="manager-item-heading">

                          <strong>
                            {item.foodName}
                          </strong>

                          <span>
                            &#215; {item.quantity}
                          </span>

                        </div>

                        <div className="manager-item-details">

                          <span>
                            Spice: {item.spiceLevel}
                          </span>

                          <span>
                            Preparation: {item.preparationTimeMinutes} min
                          </span>

                        </div>

                        {(item.selectedAddons ?? []).length > 0 && (

                          <div className="manager-addons">

                            <span>Add-ons:</span>

                            {item.selectedAddons.map(
                              (addon, addonIndex) => (

                                <span key={addonIndex}>
                                  {addon.name} (+{formatMoney(addon.price)})
                                </span>

                              )
                            )}

                          </div>

                        )}

                        <div className="manager-item-price">
                          {formatMoney(item.lineTotal)}
                        </div>

                      </div>

                    ))}

                  </div>

                  {/* CUSTOMER NOTE */}

                  {order.customerNote && (

                    <div className="manager-customer-note">
                      <strong>Customer note:</strong>
                      <p>{order.customerNote}</p>
                    </div>

                  )}

                  {/* ORDER TOTAL */}

                  <div className="manager-order-summary">

                    <div>
                      <span>Estimated preparation time</span>
                      <strong>
                        {order.totalPreparationWorkMinutes} min
                      </strong>
                    </div>

                    <div>
                      <span>Order total</span>
                      <strong>
                        {formatMoney(order.totalAmount)}
                      </strong>
                    </div>

                  </div>

                  {actionError?.order === order.orderNumber && <p role="alert">{actionError.message}</p>}
                  {/* ORDER ACTIONS */}

                  {nextAction && (

                    <div className="manager-order-actions">

                      {order.status === "PENDING" && (

                        <button
                          className="manager-reject-button"
                          disabled={isUpdating}
                          onClick={() =>
                            rejectOrder(order.orderNumber)
                          }
                        >
                          Reject
                        </button>

                      )}

                      {(order.status === "ACCEPTED" ||
                        order.status === "PREPARING") && (
                        <button
                          className="manager-reject-button"
                          disabled={isUpdating}
                          onClick={() => cancelOrder(order.orderNumber)}
                        >
                          Cancel order
                        </button>
                      )}

                      <button
                        className="manager-primary-button"
                        disabled={isUpdating || (collection && order.paymentStatus!=="PAID")}
                        onClick={() =>
                          showKitchen ? setActiveView("KITCHEN") : updateStatus(order.orderNumber, nextAction.nextStatus)
                        }
                      >
                        {isUpdating
                          ? "Updating..."
                          : collection ? (order.paymentStatus==="PAID" ? "Mark collected" : "Collect payment first") : stationManaged ? "View station tickets" : showKitchen ? "Awaiting automatic assignment · View kitchen" : nextAction.label}
                      </button>

                    </div>

                  )}

                </article>

              );

            })}

          </div>

        )}

      </section>

        </>
      )}

      <footer className="manager-footer">
        Khai-Dai Restaurant Management System &#183; Manager Dashboard
      </footer>

    </main>
  );
}
