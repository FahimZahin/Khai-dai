import { useEffect, useState } from "react";

type Dish = { id: number; name: string; available: boolean };
const api = `${window.location.protocol}//${window.location.hostname}:8090`;

export default function MenuAvailability({adminKey}: {adminKey: string}) {
  const [items, setItems] = useState<Dish[]>([]);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setError("");
      try {
        const r = await fetch(`${api}/api/menu`, {signal: controller.signal, cache: "no-store"});
        if (!r.ok) throw new Error(`Menu request failed (${r.status}).`);
        const data: Dish[] = await r.json();
        if (!controller.signal.aborted) setItems(data);
      } catch {
        if (!controller.signal.aborted) setError("Could not load dish availability.");
      }
    }
    void load();
    return () => controller.abort();
  }, [attempt]);

  async function change(dish: Dish) {
    setBusy(dish.id);
    setError("");
    try {
      const r = await fetch(`${api}/api/admin/menu/${dish.id}/availability`, {
        method: "PUT",
        headers: {"Content-Type": "application/json", "X-Admin-Key": adminKey},
        body: JSON.stringify({available: !dish.available}),
      });
      if (!r.ok) throw new Error(`Could not update ${dish.name} (${r.status}).`);
      const result: {available: boolean} = await r.json();
      setItems(current => current.map(item =>
        item.id === dish.id ? {...item, available: result.available} : item));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update availability.");
    } finally {
      setBusy(null);
    }
  }

  return <section aria-label="Dish availability">
    <h2>Dish availability</h2>
    {error && <p role="alert">{error} <button type="button"
      onClick={() => setAttempt(n => n + 1)}>Reload</button></p>}
    <ul>{items.map(dish => <li key={dish.id}>
      <strong>{dish.name}</strong> · {dish.available ? "Available" : "Sold out"}{" "}
      <button type="button" disabled={busy !== null} onClick={() => void change(dish)}>
        {busy === dish.id ? "Saving…" : dish.available ? "Mark sold out" : "Make available"}
      </button>
    </li>)}</ul>
  </section>;
}