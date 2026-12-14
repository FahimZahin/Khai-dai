import Roster from "./Roster";
import {TimeClock} from "./Attendance";
import "./OperationsRecords.css";
import { useEffect, useState } from "react";

export default function ShiftControl({
  role,
  token,
}: {
  role: "chef" | "waiter";
  token: string;
}) {
  const url = new URL("/api/" + role + "/availability", location.href);
  url.port = "8090";
  const endpoint = url.href;
  const [paused, setPaused] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, {
      headers: { Authorization: "Bearer " + token },
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const value = await r.json();
        if (!controller.signal.aborted) setPaused(value);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load shift availability.");
      });
    return () => controller.abort();
  }, [endpoint, token]);
  async function change(handover = false) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(
        handover ? endpoint.replace(/availability$/, "handover") : endpoint,
        {
          method: handover ? "POST" : "PUT",
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: handover ? undefined : JSON.stringify({ paused: !paused }),
        },
      );
      if (!r.ok) throw Error();
      setPaused(handover || !paused);
    } catch {
      setError("Could not update shift availability.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="ops-record">
      <Roster role={role} secret={token}/>
      <TimeClock
        url={endpoint.replace(/availability$/, "clock")}
        token={token}
        update={setPaused}
      />

      <h3>Shift availability</h3>
      <p>
        {paused
          ? "New assignments paused. Finish any assigned work."
          : paused === false
            ? "Available for new assignments."
            : "Checking availability…"}
      </p>
      <button disabled={paused === null || busy} onClick={() => void change()}>
        {paused ? "Resume assignments" : "Pause new assignments"}
      </button>
      <button
        disabled={busy || paused === null}
        onClick={() => {
          if (
            window.confirm(
              "Release your unfinished assignments for another staff member?",
            )
          )
            void change(true);
        }}
      >
        Hand over unfinished work
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
