import Roster from "./Roster";
import Payroll from "./Payroll";
import {Attendance} from "./Attendance";
import { useCallback, useEffect, useState } from "react";
import "./StaffManagement.css";
import LiveStaffCoverage from "./LiveStaffCoverage";
import ChefWorkload from "./ChefWorkload";
import TableWaiterAssignments from "./TableWaiterAssignments";

type StaffRole = "CHEF" | "WAITER";

type Staff = {
  id: number;
  name: string;
  role: StaffRole;
  phone: string | null;
  active: boolean;
  activeOrderCount: number;
  createdAt: string;
  updatedAt: string;
};

const API =
  `${window.location.protocol}//${window.location.hostname}:8090`;

async function readError(response: Response) {
  const body = await response.text();

  try {
    const data = JSON.parse(body);
    return data.message || data.error || `Request failed (${response.status})`;
  } catch {
    return body || `Request failed (${response.status})`;
  }
}

export default function StaffManagement({
  adminKey,
}: {
  adminKey: string;
}) {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [credentialStaff, setCredentialStaff] = useState<Staff | null>(null);
  const [credentialUsername, setCredentialUsername] = useState("");
  const [credentialPassword, setCredentialPassword] = useState("");
  const [credentialSaving, setCredentialSaving] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<StaffRole>("CHEF");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [filter, setFilter] = useState<"ALL" | StaffRole>("ALL");

  const headers = {
    "X-Admin-Key": adminKey,
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  const loadStaff = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(`${API}/api/admin/staff`, {
        headers,
        cache: "no-store",
      });

      if (!response.ok) throw new Error(await readError(response));

      const data: Staff[] = await response.json();
      if (!Array.isArray(data)) throw new Error("Invalid staff response.");

      setStaff(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load staff.");
    } finally {
      setLoading(false);
    }
  }, [adminKey]);

  useEffect(() => {
    void loadStaff();
  }, [loadStaff]);

  const resetForm = () => {
    setName("");
    setPhone("");
    setRole("CHEF");
    setEditingId(null);
  };

  const submitStaff = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!name.trim()) {
      setError("Enter a staff name.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const editing = editingId !== null;

      const response = await fetch(
        editing
          ? `${API}/api/admin/staff/${editingId}`
          : `${API}/api/admin/staff`,
        {
          method: editing ? "PATCH" : "POST",
          headers,
          body: JSON.stringify({
            name: name.trim(),
            ...(editing ? {} : { role }),
            phone: phone.trim() || null,
          }),
        }
      );

      if (!response.ok) throw new Error(await readError(response));

      resetForm();
      await loadStaff();

      setSuccess(editing ? "Staff member updated." : "Staff member added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save staff.");
    } finally {
      setSaving(false);
    }
  };

  const editStaff = (member: Staff) => {
    setEditingId(member.id);
    setName(member.name);
    setPhone(member.phone ?? "");
    setRole(member.role);
    setError("");
    setSuccess("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleActive = async (member: Staff) => {
    setError("");
    setSuccess("");

    const action = member.active ? "deactivate" : "activate";

    if (!window.confirm(`${action} ${member.name}?`)) return;

    try {
      const response = await fetch(
        `${API}/api/admin/staff/${member.id}/active`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({ active: !member.active }),
        }
      );

      if (!response.ok) throw new Error(await readError(response));

      await loadStaff();
      setSuccess(`${member.name} ${action}d successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update staff.");
    }
  };

  const saveCredentials = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!credentialStaff) return;

    const username = credentialUsername.trim().toLowerCase();

    if (!/^[a-z0-9._-]{3,50}$/.test(username)) {
      setError("Username must be 3-50 characters using letters, numbers, dots, underscores or hyphens.");
      return;
    }

    if (credentialPassword.length < 5 || credentialPassword.length > 72) {
      setError("Password must contain 5-72 characters.");
      return;
    }

    setCredentialSaving(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch(
        `${API}/api/admin/staff/${credentialStaff.id}/credentials`,
        {
          method: "PUT",
          headers,
          body: JSON.stringify({
            username,
            password: credentialPassword
          })
        }
      );

      if (!response.ok) throw new Error(await readError(response));

      setCredentialStaff(null);
      setCredentialUsername("");
      setCredentialPassword("");

      setSuccess(`Login credentials saved for ${credentialStaff.name}.`);
      await loadStaff();
    }catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save credentials.");
    }finally {
      setCredentialSaving(false);
    }
  };

  const openCredentials = (member: Staff) => {
    setCredentialStaff(member);
    setCredentialUsername("");
    setCredentialPassword("");
    setError("");
    setSuccess("");
  };

  const chefs = staff.filter((s) => s.role === "CHEF");
  const waiters = staff.filter((s) => s.role === "WAITER");
  const activeChefs = chefs.filter((s) => s.active).length;
  const activeWaiters = waiters.filter((s) => s.active).length;

  const filteredStaff = staff.filter(
    (s) => filter === "ALL" || s.role === filter
  );

  return (
    <section className="staff-page">
      <TableWaiterAssignments adminKey={adminKey} />
      <header className="staff-heading">
        <div>
          <span className="staff-eyebrow">RESTAURANT OPERATIONS</span>
          <h2>Staff Management</h2>
          <p>Manage your kitchen and restaurant team.</p>
        </div>

        <button className="staff-refresh" onClick={() => void loadStaff()}>
          ↻ Refresh
        </button>
      </header>

      <div className="staff-stats">
        <article>
          <span>Total staff</span>
          <strong>{staff.length}</strong>
        </article>
        <article>
          <span>Active chefs</span>
          <strong>{activeChefs}</strong>
        </article>
        <article>
          <span>Active waiters</span>
          <strong>{activeWaiters}</strong>
        </article>
        <article>
          <span>Active chef orders</span>
          <strong>
            {chefs.reduce((sum, chef) => sum + chef.activeOrderCount, 0)}
          </strong>
        </article>
      </div>

      {error && <div className="staff-alert staff-alert-error">{error}</div>}
      {success && <div className="staff-alert staff-alert-success">{success}</div>}

      <Roster role="admin" secret={adminKey} staff={staff}/>
      <Payroll adminKey={adminKey}/>

      <Attendance adminKey={adminKey}/>

      <LiveStaffCoverage adminKey={adminKey} />
      {!loading && !error && <ChefWorkload staff={staff} />}

      <div className="staff-layout">
        <form className="staff-form" onSubmit={submitStaff}>
          <h3>{editingId !== null ? "Edit staff member" : "Add staff member"}</h3>

          <label htmlFor="staff-name">Full name</label>
          <input
            id="staff-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter full name"
            maxLength={100}
            required
          />

          <label htmlFor="staff-phone">Phone number</label>
          <input
            id="staff-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Optional phone number"
            maxLength={30}
          />

          {editingId === null && (
            <>
              <label htmlFor="staff-role">Staff role</label>
              <select
                id="staff-role"
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
              >
                <option value="CHEF">Chef</option>
                <option value="WAITER">Waiter</option>
              </select>
            </>
          )}

          <button className="staff-submit" type="submit" disabled={saving}>
            {saving
              ? "Saving..."
              : editingId !== null
                ? "Save changes"
                : "Add staff member"}
          </button>

          {editingId !== null && (
            <button
              type="button"
              className="staff-cancel"
              onClick={resetForm}
            >
              Cancel editing
            </button>
          )}
        </form>

        <div className="staff-list-panel">
          <div className="staff-list-heading">
            <div>
              <h3>Restaurant team</h3>
              <p>{staff.length} registered staff members</p>
            </div>

            <select
              aria-label="Filter staff"
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
            >
              <option value="ALL">All staff</option>
              <option value="CHEF">Chefs</option>
              <option value="WAITER">Waiters</option>
            </select>
          </div>

          {loading ? (
            <div className="staff-empty">Loading staff...</div>
          ) : filteredStaff.length === 0 ? (
            <div className="staff-empty">No staff members found.</div>
          ) : (
            <div className="staff-table-wrap">
              <table className="staff-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Workload</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStaff.map((member) => (
                    <tr key={member.id}>
                      <td>
                        <strong>{member.name}</strong>
                        <small>{member.phone || "No phone added"}</small>
                      </td>
                      <td>
                        <span className={`staff-role staff-role-${member.role.toLowerCase()}`}>
                          {member.role}
                        </span>
                      </td>
                      <td>
                        {member.role === "CHEF"
                          ? `${member.activeOrderCount} active orders`
                          : "—"}
                      </td>
                      <td>
                        <span className={member.active ? "staff-status-active" : "staff-status-inactive"}>
                          {member.active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td>
                        <div className="staff-actions">
                          <button onClick={() => editStaff(member)}>Edit</button>
                          {(member.role === "CHEF" || member.role === "WAITER") && (
                            <button
                              className="staff-credential-button"
                              onClick={() => openCredentials(member)}
                            >
                              Set / Reset Login
                            </button>
                          )}
                          <button
                            className={member.active ? "staff-deactivate" : "staff-activate"}
                            onClick={() => void toggleActive(member)}
                          >
                            {member.active ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {credentialStaff && (
        <div
          className="staff-modal-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !credentialSaving) {
              setCredentialStaff(null);
              setCredentialUsername("");
              setCredentialPassword("");
            }
          }}
        >
          <form className="staff-credential-modal" onSubmit={saveCredentials}>
            <div className="staff-modal-heading">
              <div>
                <span className="staff-eyebrow">ACCOUNT SECURITY</span>
                <h3>Chef Login Credentials</h3>
                <p>Set or reset login access for {credentialStaff.name}.</p>
              </div>
              <button
                type="button"
                className="staff-modal-close"
                disabled={credentialSaving}
                onClick={() => setCredentialStaff(null)}
              >
                ×
              </button>
            </div>

            <label htmlFor="credential-username">Username</label>
            <input
              id="credential-username"
              value={credentialUsername}
              onChange={(e) => setCredentialUsername(e.target.value)}
              placeholder="e.g. chef1"
              minLength={3}
              maxLength={50}
              autoComplete="off"
              required
            />

            <label htmlFor="credential-password">New password</label>
            <input
              id="credential-password"
              type="password"
              value={credentialPassword}
              onChange={(e) => setCredentialPassword(e.target.value)}
              placeholder="Enter new password"
              minLength={5}
              maxLength={72}
              autoComplete="new-password"
              required
            />

            <p className="staff-credential-hint">
              Password must contain 5-72 characters. Existing passwords cannot be viewed.
            </p>

            <div className="staff-modal-actions">
              <button
                type="button"
                className="staff-cancel"
                disabled={credentialSaving}
                onClick={() => setCredentialStaff(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="staff-submit"
                disabled={credentialSaving}
              >
                {credentialSaving ? "Saving..." : "Save Credentials"}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
