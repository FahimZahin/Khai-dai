import { useCallback, useEffect, useState } from "react";
import "./TableWaiterAssignments.css";

type Staff = {
  id: number;
  name: string;
  role: "CHEF" | "WAITER";
  active: boolean;
};

type TableAssignment = {
  tableId: number;
  tableNumber: number;
  active: boolean;
  assignedWaiterId: number | null;
  assignedWaiterName: string | null;
};

const API = `${window.location.protocol}//${window.location.hostname}:8090`;

async function responseError(response: Response) {
  const body = await response.text();
  try {
    const data = JSON.parse(body);
    return data.message || data.error || `Request failed (${response.status})`;
  } catch {
    return body || `Request failed (${response.status})`;
  }
}

export default function TableWaiterAssignments({
  adminKey,
}: {
  adminKey: string;
}) {
  const [tables, setTables] = useState<TableAssignment[]>([]);
  const [waiters, setWaiters] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingTable, setSavingTable] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const headers = {
    "X-Admin-Key": adminKey,
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [tableResponse, staffResponse] = await Promise.all([
        fetch(`${API}/api/admin/tables/assignments`, {
          headers,
          cache: "no-store",
        }),
        fetch(`${API}/api/admin/staff`, {
          headers,
          cache: "no-store",
        }),
      ]);

      if (!tableResponse.ok) throw new Error(await responseError(tableResponse));
      if (!staffResponse.ok) throw new Error(await responseError(staffResponse));

      const [tableData, staffData]: [TableAssignment[], Staff[]] =
        await Promise.all([tableResponse.json(), staffResponse.json()]);

      setTables(Array.isArray(tableData) ? tableData : []);
      setWaiters(
        Array.isArray(staffData)
          ? staffData.filter((member) => member.role === "WAITER" && member.active)
          : []
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load table assignments.");
    } finally {
      setLoading(false);
    }
  }, [adminKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const assign = async (table: TableAssignment, value: string) => {
    setSavingTable(table.tableNumber);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `${API}/api/admin/tables/${table.tableNumber}/waiter`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            waiterId: value ? Number(value) : null,
          }),
        }
      );
      if (!response.ok) throw new Error(await responseError(response));

      const updated: TableAssignment = await response.json();
      setTables((previous) =>
        previous.map((item) =>
          item.tableNumber === updated.tableNumber ? updated : item
        )
      );
      setNotice(`Table ${updated.tableNumber} assignment saved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save assignment.");
      await load();
    } finally {
      setSavingTable(null);
    }
  };

  const assignedCount = (waiterId: number) =>
    tables.filter((table) => table.assignedWaiterId === waiterId && table.active).length;

  return (
    <section className="table-assignments">
      <header className="table-assignments-heading">
        <div>
          <span className="staff-eyebrow">FLOOR OPERATIONS</span>
          <h3>Waiter – Table Assignments</h3>
          <p>Assign each active table to a waiter. A waiter can manage multiple tables.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading}>
          {loading ? "Loading..." : "Refresh"}
        </button>
      </header>

      {error && <div className="table-assignment-error" role="alert">{error}</div>}
      {notice && <div className="table-assignment-notice" role="status">{notice}</div>}

      <div className="table-assignment-waiter-summary">
        {waiters.map((waiter) => (
          <div key={waiter.id}>
            <strong>{waiter.name}</strong>
            <span>{assignedCount(waiter.id)} assigned tables</span>
          </div>
        ))}
        {waiters.length === 0 && (
          <p>No active waiters available. Add or activate a waiter in Staff Management.</p>
        )}
      </div>

      {loading ? (
        <p className="table-assignment-empty">Loading table assignments...</p>
      ) : tables.length === 0 ? (
        <p className="table-assignment-empty">No restaurant tables found.</p>
      ) : (
        <div className="table-assignment-grid">
          {tables.map((table) => (
            <article className="table-assignment-card" key={table.tableId}>
              <div>
                <span>TABLE</span>
                <strong>{table.tableNumber}</strong>
              </div>
              <label htmlFor={`table-waiter-${table.tableNumber}`}>Assigned waiter</label>
              <select
                id={`table-waiter-${table.tableNumber}`}
                value={table.assignedWaiterId ?? ""}
                disabled={!table.active || savingTable === table.tableNumber}
                onChange={(event) => void assign(table, event.target.value)}
              >
                <option value="">Unassigned</option>
                {waiters.map((waiter) => (
                  <option key={waiter.id} value={waiter.id}>
                    {waiter.name}
                  </option>
                ))}
              </select>
              <small>
                {!table.active
                  ? "Inactive table"
                  : savingTable === table.tableNumber
                    ? "Saving assignment..."
                    : table.assignedWaiterName
                      ? `Handled by ${table.assignedWaiterName}`
                      : "No waiter assigned"}
              </small>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}