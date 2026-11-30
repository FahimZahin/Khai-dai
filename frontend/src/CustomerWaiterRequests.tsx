import { useState } from "react";
import "./CustomerWaiterRequests.css";

const API = `${window.location.protocol}//${window.location.hostname}:8090`;
const tableToken =
  new URLSearchParams(window.location.search).get("tableToken")?.trim() ?? "";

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

      setNotice(
        data.assigned
          ? `${label} request sent. An available waiter has been notified.`
          : `${label} request received. All waiters are busy, so your request is queued automatically.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to send request."
      );
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="customer-waiter-help" aria-label="Table service">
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
            disabled={!!busy}
            onClick={() => void sendRequest(choice.type, choice.label)}
          >
            <span>{choice.icon}</span>
            {busy === choice.type ? "Sending..." : choice.label}
          </button>
        ))}
      </div>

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