import { useEffect, useState } from "react";
import "./TableCapacity.css";

type Table = { tableNumber: number; seats: number | null };
const api = `${window.location.protocol}//${window.location.hostname}:8090/api/admin/tables`;

export default function TableCapacity({adminKey}: {adminKey: string}) {
  const [tables, setTables] = useState<Table[]>([]);
  const [edits, setEdits] = useState<Record<number,string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const r = await fetch(`${api}/capacities`, {
          headers: {"X-Admin-Key": adminKey}, signal: controller.signal, cache: "no-store"
        });
        if (!r.ok) throw new Error();
        const rows: Table[] = await r.json();
        if (!controller.signal.aborted) {
          setTables(rows);
          setMessage("");
        }
      } catch {
        if (!controller.signal.aborted) setMessage("Could not load table capacities.");
      }
    }
    void load();
    return () => controller.abort();
  }, [adminKey, attempt]);

  async function save(table: Table) {
    const seats = Number(edits[table.tableNumber]);
    if (!Number.isInteger(seats) || seats < 1 || seats > 20) {
      setMessage("Enter a whole number from 1 to 20.");
      return;
    }
    setBusy(table.tableNumber);
    setMessage("");
    try {
      const r = await fetch(`${api}/${table.tableNumber}/capacity`, {
        method: "PUT", headers: {"Content-Type":"application/json","X-Admin-Key":adminKey},
        body: JSON.stringify({seats})
      });
      if (r.status === 409) throw new Error("An active or upcoming booking needs more seats.");
      if (!r.ok) throw new Error(`Could not save table capacity (${r.status}).`);
      const updated: Table = await r.json();
      setTables(rows => rows.map(t => t.tableNumber === updated.tableNumber ? updated : t));
      setEdits(previous => {
        const next = {...previous};
        delete next[updated.tableNumber];
        return next;
      });
      setMessage(`Table ${updated.tableNumber} now seats ${updated.seats}.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save capacity.");
    } finally {
      setBusy(null);
    }
  }

  return <details className="table-capacity">
    <summary>Table capacity</summary>
    <p>Set the number of guests each table can seat.</p>
    {message && <p role="status">{message} {!tables.length &&
      <button type="button" onClick={() => setAttempt(n => n + 1)}>Retry</button>}</p>}
    <div className="table-capacity-grid">{tables.map(t =>
      <form key={t.tableNumber} onSubmit={e => { e.preventDefault(); void save(t); }}>
        <label>Table {t.tableNumber}
          <input type="number" min="1" max="20" step="1" required placeholder="Not set"
            aria-label={`Seat capacity for table ${t.tableNumber}`}
            value={edits[t.tableNumber] ?? t.seats ?? ""}
            disabled={busy !== null}
            onChange={e => setEdits({...edits, [t.tableNumber]: e.target.value})} />
        </label>
        <button disabled={busy !== null || edits[t.tableNumber] === undefined}>
          {busy === t.tableNumber ? "Saving…" : "Save"}
        </button>
      </form>
    )}</div>
  </details>;
}