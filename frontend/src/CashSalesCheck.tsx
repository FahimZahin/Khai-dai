import "./DrawerCount.css";
import DrawerCount from "./DrawerCount";
import { useState } from "react";

function paisa(value: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  return match ? BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0")) : null;
}

function money(amount: bigint) {
  return "৳" + (amount / 100n) + "." + String(amount % 100n).padStart(2, "0");
}

export default function CashSalesCheck({ expected }: { expected: number | string }) {
  const [count, setCount] = useState("");
  const recorded = paisa(String(expected));
  const counted = paisa(count);
  const difference = recorded !== null && counted !== null ? counted - recorded : null;
  return (
    <section className="analytics-panel" aria-label="Cash sales check">
      <h2>Cash sales check</h2>
      <p>Enter the cash collected from sales for this report period. Exclude the opening float and account for any cash removed from the drawer.</p>
      <p>Recorded cash sales: <strong>{recorded === null ? "Unavailable" : money(recorded)}</strong></p>
      <label>Counted sales cash (BDT) <input type="text" inputMode="decimal"
        value={count} onChange={event => setCount(event.target.value)} /></label>
      <p role="status">{count.trim() === "" ? "" : counted === null
        ? "Enter a positive amount or zero with up to two decimal places."
        : difference === null ? "Recorded sales unavailable."
        : difference === 0n ? "Balanced"
        : difference > 0n ? "Over by " + money(difference) : "Short by " + money(-difference)}</p>
      <DrawerCount apply={setCount} />
    </section>
  );
}
