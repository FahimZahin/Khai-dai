type Member = {
  id: number;
  name: string;
  role: string;
  active: boolean;
  activeOrderCount: number;
};

export default function ChefWorkload({ staff }: { staff: Member[] }) {
  const chefs = staff.filter(m => m.role === "CHEF" && m.active)
    .sort((a, b) => a.activeOrderCount - b.activeOrderCount ||
      a.name.localeCompare(b.name) || a.id - b.id);
  const minimum = chefs[0]?.activeOrderCount;
  const lightest = chefs.filter(m => m.activeOrderCount === minimum);
  return (
    <section className="staff-form" aria-label="Chef workload">
      <h3>Chef workload</h3>
      {chefs.length === 0 ? <p>No active chefs.</p> : <>
        <p>{lightest.length === chefs.length && chefs.length > 1
          ? "All active chefs have the same assigned workload."
          : "Lightest assigned workload: " + lightest.map(m => m.name).join(", ")}</p>
        <ul>{chefs.map(m => (
          <li key={m.id}><strong>{m.name}</strong> · {m.activeOrderCount} active {m.activeOrderCount === 1 ? "order" : "orders"}</li>
        ))}</ul>
      </>}
    </section>
  );
}
