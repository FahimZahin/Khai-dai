import {GuestTime} from "./KitchenDelay";
import {QRCodeSVG} from "qrcode.react";
import "./PickupSlip.css";
import ServingProgress from "./ServingProgress";

import { useEffect, useState } from "react";
import "./OrderReceipt.css";

type TrackedOrderItem = {
  kitchenState?: string | null;
  cookStarted?: string | null;
  foodId: number;
  foodName: string;
  quantity: number;
  unitPrice: number | string;
  lineTotal: number | string;
  spiceLevel: string;
  preparationTimeMinutes: number;
  selectedAddons: {
    name: string;
    price: number | string;
  }[];
};

type TrackedOrder = {
  pickupAt?: string;
  packingFee?: number;
  id: number;
  orderNumber: string;
  tableNumber: number | null;
  status: string;
  totalAmount: number | string;
  foodSubtotal?: number | string;
  reservationCredit?: number | string;
  totalPreparationWorkMinutes: number;
  createdAt: string;
  items: TrackedOrderItem[];
};

type Props = {
  orderNumber: string;
  paymentResult: string | null;
  onContinueBrowsing: () => void;
  onDone: () => void;
};

const API_BASE_URL =
  `${window.location.protocol}//${window.location.hostname}:8090`;

const TRACKING_INTERVAL = 5000;

const PAYMENT_RESULT_MESSAGES: Record<
  string,
  { title: string; description: string }
> = {
  paid: {
    title: "Payment successful!",
    description:
      "Your payment has been verified. The restaurant has received your order.",
  },
  pending: {
    title: "Payment verification pending",
    description:
      "We're still checking your payment. Your order status will continue updating.",
  },
  failed: {
    title: "Payment failed",
    description:
      "Your payment could not be completed. If money was deducted, please contact restaurant staff.",
  },
  cancelled: {
    title: "Payment cancelled",
    description:
      "You cancelled the payment. Your order has not been confirmed.",
  },
  refunded: {
    title: "Payment refunded",
    description:
      "Your payment has been refunded. Contact restaurant staff if you need assistance.",
  },
};

const TRACKING_STEPS = [
  { status: "PENDING", label: "Order received", description: "Your order has been received." },
  { status: "ACCEPTED", label: "Order accepted", description: "The restaurant accepted your order." },
  { status: "PREPARING", label: "Preparing", description: "Our kitchen is preparing your food." },
  { status: "READY", label: "Ready to serve", description: "Your food is ready!" },
  { status: "SERVED", label: "Served", description: "Enjoy your meal!" },
];

const formatMoney = (amount: number | string) =>
  `৳${Number(amount).toFixed(2)}`;

export default function OrderTracking({
  orderNumber,
  paymentResult,
  onContinueBrowsing,
  onDone,
}: Props) {

  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {

    let disposed = false;
    let requestInProgress = false;

    const loadOrder = async () => {

      if (requestInProgress) return;

      requestInProgress = true;

      try {

        const response = await fetch(
          `${API_BASE_URL}/api/orders/${encodeURIComponent(orderNumber)}`,
          {
            method: "GET",
            headers: {
              Accept: "application/json",
            },
            cache: "no-store",
          }
        );

        if (!response.ok) {

          let message = `Unable to retrieve order (${response.status}).`;

          try {
            const data = await response.json();
            message = data.detail || data.message || message;
          } catch {
            // Keep the default error message.
          }

          throw new Error(message);
        }

        const data: TrackedOrder = await response.json();

        if (!data || data.orderNumber !== orderNumber) {
          throw new Error("Unexpected order information received.");
        }

        if (!disposed) {
          setOrder(data);
          setError("");
        }

      } catch (err) {

        if (!disposed) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to update order status."
          );
        }

      } finally {

        requestInProgress = false;

        if (!disposed) {
          setLoading(false);
        }
      }
    };

    void loadOrder();

    const interval = window.setInterval(
      loadOrder,
      TRACKING_INTERVAL
    );

    return () => {
      disposed = true;
      window.clearInterval(interval);
    };

  }, [orderNumber, retryKey]);

  const status = order?.status ?? "PENDING";

  const paymentMessage = paymentResult
    ? PAYMENT_RESULT_MESSAGES[paymentResult] ?? null
    : null;

  const isRejected = status === "REJECTED";
  const isCancelled = status === "CANCELLED";
  const pickup = order?.tableNumber === null; const isServed = status === "SERVED";

  const isTerminal = isRejected || isCancelled || isServed;

  let code = "";

  try {
    code = sessionStorage.getItem(
      "pickup." + orderNumber
    ) || "";
  } catch {
    // Storage may be unavailable.
  }

  useEffect(() => {
    if (pickup && isTerminal) {
      try {
        sessionStorage.removeItem(
          "pickup." + orderNumber
        );
      } catch {
        // Ignore unavailable storage.
      }
    }
  }, [pickup,isTerminal,orderNumber]);

  useEffect(() => {
    if (!pickup) return;

    try {

      if (isTerminal) {
        localStorage.removeItem(
          "saved." + orderNumber
        );

        if (
          localStorage.getItem("lastParcel") ===
          orderNumber
        ) {
          localStorage.removeItem("lastParcel");
        }
      }

      if (
        status === "READY" &&
        !sessionStorage.getItem("alert." + orderNumber)
      ) {

        if (
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          new Notification(
            "Khai-Dai: your parcel is ready",
            {tag:orderNumber}
          );
        }

        navigator.vibrate?.([250,100,250]);

        sessionStorage.setItem(
          "alert." + orderNumber,
          "1"
        );
      }

    } catch {
      // Browser notification support varies.
    }
  }, [pickup,status,isTerminal,orderNumber]);

  const currentStep = TRACKING_STEPS.findIndex(
    (step) => step.status === status
  );

  return (

    <section className="order-tracking-card">

      <div className="order-tracking-header">

        <span className="eyebrow">
          KHAI-DAI ORDER TRACKING
        </span>

        <h2>Your order</h2>

        <strong className="order-tracking-number">
          {orderNumber}
        </strong>

        {order && (
          <span className={`order-tracking-status status-${status.toLowerCase()}`}>
            {pickup && isServed ? "COLLECTED" : status.replaceAll("_", " ")}
          </span>
        )}

      </div>

      {paymentMessage && (
        <div
          className={`payment-result-banner payment-result-${paymentResult}`}
          role="status"
          aria-live="polite"
        >
          <strong>{paymentMessage.title}</strong>
          <p>{paymentMessage.description}</p>
        </div>
      )}

      {loading && !order && (
        <div className="order-tracking-loading">
          <p>Loading your order information...</p>
        </div>
      )}

      {error && (
        <div className="order-tracking-error" role="alert">
          {error}
          <p>We'll automatically try again.</p>

          {!order && (
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setRetryKey((value) => value + 1);
              }}
            >
              Try again
            </button>
          )}
        </div>
      )}

      {order && (

        <>

          {pickup && !isRejected && !isCancelled && (
            <aside className="kd-slip">

              {order.pickupAt && (
                <p>
                  Pickup target: {
                    new Date(
                      order.pickupAt
                    ).toLocaleString()
                  }
                  {" / "}
                  Packing BDT {order.packingFee}
                </p>
              )}

              {!isTerminal && code && (
                <button
                  type="button"
                  onClick={() => {
                    if (!confirm(
                      "Save this pickup code on this private device? " +
                      "Anyone using this browser can restore it."
                    )) return;

                    try {
                      localStorage.setItem(
                        "saved." + orderNumber,
                        code
                      );

                      localStorage.setItem(
                        "lastParcel",
                        orderNumber
                      );

                      alert("Saved on this device");

                    } catch {
                      alert(
                        "Storage unavailable. Print the slip instead."
                      );
                    }
                  }}
                >
                  Save pickup on device
                </button>
              )}

              {!isTerminal &&
                "Notification" in window &&
                Notification.permission === "default" && (
                  <button
                    type="button"
                    onClick={() =>
                      void Notification.requestPermission()
                    }
                  >
                    Enable ready alert
                  </button>
                )}

              <strong>Khai-Dai / Takeaway</strong>

              <p>{orderNumber}</p>

              <p>
                {new Date(order.createdAt).toLocaleString()}
              </p>

              {!isServed && (
                code ? (
                  <>
                    <QRCodeSVG
                      value={code}
                      size={130}
                      marginSize={4}
                    />

                    <b>{code}</b>

                    <p>
                      Save this code.
                      Show it only at pickup.
                    </p>
                  </>
                ) : (
                  <p>
                    Use the original checkout tab
                    or your saved pickup slip.
                  </p>
                )
              )}

              {order.items?.map((i,n) => (
                <div key={n}>
                  <span>
                    {i.quantity} x {i.foodName}
                  </span>

                  <span>
                    {formatMoney(i.lineTotal)}
                  </span>
                </div>
              ))}

              <div>
                <strong>Total</strong>

                <strong>
                  {formatMoney(order.totalAmount)}
                </strong>
              </div>

              <p role="status">
                {isServed
                  ? "Collected and paid"
                  : status === "READY"
                    ? "Ready for collection"
                    : "Order slip - payment not confirmed here"}
              </p>

              <button
                type="button"
                className="primary-button"
                onClick={() => window.print()}
              >
                {isServed
                  ? "Print receipt"
                  : "Print pickup slip"}
              </button>

            </aside>
          )}

          <div className="order-tracking-details">

            <div>
              <span>{pickup ? "Order type" : "Table"}</span>
              <strong>{pickup ? "Takeaway" : order.tableNumber}</strong>
            </div>

            <div>
              <span>Order total</span>
              <strong>
                {formatMoney(order.totalAmount)}
              </strong>
            </div>

            <div>
              <span>Estimated preparation</span>
              <strong>
                {order.totalPreparationWorkMinutes} min
              </strong>
            </div>

          </div>

          {isRejected && (
            <div className="order-tracking-terminal rejected">
              <strong>Order rejected</strong>
              <p>
                Unfortunately, the restaurant could not accept
                your order. Please contact our staff for assistance.
              </p>
            </div>
          )}

          {isCancelled && (
            <div className="order-tracking-terminal cancelled">
              <strong>Order cancelled</strong>
              <p>
                This order has been cancelled. Please contact
                our staff if you need assistance.
              </p>
            </div>
          )}

          {!isRejected && !isCancelled && (

            <div className="order-tracking-progress">

              <h3>
                {isServed
                  ? (pickup ? "Order collected" : "Your order has been served!")
                  : status === "PENDING"
                    ? "Waiting for restaurant approval"
                    : status === "ACCEPTED"
                      ? "Your order has been accepted!"
                      : status === "PREPARING"
                        ? "Your food is being prepared!"
                        : status === "READY"
                          ? (pickup ? "Ready for collection. Show your order number at the counter." : "Your food is ready!")
                          : "Order progress"}
              </h3>

              <ol className="order-tracking-timeline">

                {TRACKING_STEPS.map((step, index) => {

                  const completed =
                    isServed || index < currentStep;

                  const current =
                    !isServed && index === currentStep;

                  return (

                    <li
                      key={step.status}
                      className={[
                        "order-tracking-step",
                        completed ? "completed" : "",
                        current ? "current" : "",
                      ].join(" ")}
                    >

                      <span className="order-tracking-marker">
                        {completed ? "✓" : index + 1}
                      </span>

                      <div className="order-tracking-step-content">

                        <strong>{pickup && step.status==="READY" ? "Ready for pickup" : pickup && step.status==="SERVED" ? "Collected" : step.label}</strong>

                        <p>{pickup && step.status==="SERVED" ? "Counter pickup complete" : step.description}</p>

                        {current && (
                          <small>Current status</small>
                        )}

                      </div>

                    </li>

                  );

                })}

              </ol>

            </div>

          )}

          <div className="order-tracking-items">

            <h3>Order summary</h3>
            <GuestTime
              items={order.items ?? []}
              status={status}
            />

            {!pickup && <ServingProgress items={order.items ?? []} status={status} />}

            {order.items?.map((item, index) => (

              <div
                className="order-tracking-item"
                key={`${item.foodId}-${index}`}
              >

                <div className="order-tracking-item-main">

                  <strong>
                    {item.foodName} × {item.quantity}{item.kitchenState && " · " + item.kitchenState.toLowerCase()}
                  </strong>

                  <span>
                    {formatMoney(item.lineTotal)}
                  </span>

                </div>

                <small>
                  Spice: {item.spiceLevel}
                </small>

                {item.selectedAddons?.length > 0 && (
                  <small>
                    Add-ons:{" "}
                    {item.selectedAddons
                      .map((addon) => addon.name)
                      .join(", ")}
                  </small>
                )}

              </div>

            ))}

            {Number(order.reservationCredit ?? 0) > 0 && order.foodSubtotal != null && (
              <dl className="order-receipt-totals" aria-label="Order price breakdown">
                <div>
                  <dt>Food subtotal</dt>
                  <dd>{formatMoney(order.foodSubtotal)}</dd>
                </div>
                <div className="order-receipt-credit">
                  <dt>Reservation deposit applied</dt>
                  <dd>−{formatMoney(order.reservationCredit ?? 0)}</dd>
                </div>
                <div className="order-receipt-final">
                  <dt>Order total</dt>
                  <dd>{formatMoney(order.totalAmount)}</dd>
                </div>
              </dl>
            )}

          </div>

          <p className="order-tracking-refresh-note">
            <span className="tracking-live-dot" />
            Order status automatically updates every 5 seconds.
          </p>

        </>

      )}

      <div className="order-tracking-actions">

        {isTerminal ? (

          <button
            type="button"
            className="order-tracking-done"
            onClick={onDone}
          >
            Done
          </button>

        ) : (

          <button
            type="button"
            className="order-tracking-continue"
            onClick={onContinueBrowsing}
          >
            Continue browsing
          </button>

        )}

      </div>

    </section>

  );
}
