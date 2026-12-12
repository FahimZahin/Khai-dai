import { useEffect, useState } from "react";

type Member = {
  paused?:boolean;
  id: number;
  name: string;
  role: string;
  station: string | null;
  online: boolean;
  dishes: number;
  orders: number;
  calls: number;
};

function available(member: Member) {
  return member.online && !member.paused && member.dishes + member.orders + member.calls === 0;
}

export default function LiveStaffCoverage({ adminKey }: { adminKey: string }) {
  const [rows, setRows] = useState<Member[] | null>(null);
  const [error, setError] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer = 0;

    async function refresh() {
      try {
        const url = new URL("/api/admin/staff/live-coverage", window.location.href);
        url.port = "8090";
        const response = await fetch(url, {
          headers: { "X-Admin-Key": adminKey },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("HTTP " + response.status);
        const data: Member[] = await response.json();
        if (!controller.signal.aborted) {
          setRows(data);
          setError("");
        }
      } catch {
        if (!controller.signal.aborted) {
          setError("Live coverage unavailable. Retrying in 10 seconds.");
        }
      } finally {
        if (!controller.signal.aborted) timer = window.setTimeout(refresh, 10000);
      }
    }

    void refresh();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [adminKey]);

  const visible = rows?.filter(member => !freeOnly || available(member)) ?? [];

  return (
    <section className="staff-list-panel" aria-label="Live shift coverage">
      <h2>Live shift coverage</h2>
      {error && <p role="alert">{error}</p>}
      {!error && !rows && <p>Loading shift coverage...</p>}
      {!error && rows && (
        <>
          <p>
            {rows.filter(m => m.role === "CHEF" && available(m)).length} chefs free
            {" · "}
            {rows.filter(m => m.role === "WAITER" && available(m)).length} waiters free
          </p>
          <label>
            <input type="checkbox" checked={freeOnly}
              onChange={event => setFreeOnly(event.target.checked)} />
            {" "}Show available staff only
          </label>
          {visible.length === 0 ? <p>No staff match this view.</p> : (
            <div className="staff-table-wrap">
              <table className="staff-table">
                <thead>
                  <tr>
                    {["Staff", "Station or role", "Availability", "Dish tickets",
                      "Whole orders", "Calls & cleaning"].map(title => <th key={title}>{title}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {visible.map(member => (
                    <tr key={member.id}>
                      <th scope="row">{member.name}</th>
                      <td>{member.role === "WAITER" ? "Waiter" :
                        (member.station ?? "ALL_STATIONS").replaceAll("_", " ").toLowerCase()}</td>
                      <td>{!member.online ? "Signed out" : member.paused ? "On break" : available(member) ? "Available" : "Assigned"}</td>
                      <td>{member.dishes}</td>
                      <td>{member.orders}</td>
                      <td>{member.calls}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
