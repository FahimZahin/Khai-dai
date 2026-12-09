import { useState } from "react";

function readPaisa(text: string) {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  return m ? BigInt(m[1]) * 100n + BigInt((m[2] ?? "").padEnd(2,"0")) : null;
}

export default function DrawerCount({ apply }: { apply: (value: string) => void }) {
  const [values, setValues] = useState(["", "", "", ""]);
  const labels = ["Closing drawer cash", "Opening float", "Non-sales cash added", "Cash removed"];
  const amounts = values.map((v,i) => readPaisa(i > 0 && !v.trim() ? "0" : v));
  const [close, opening, added, removed] = amounts;
  const net = close === null || opening === null || added === null || removed === null
    ? null : close - opening - added + removed;
  const valid = net !== null && net >= 0n;
  const amount = valid ? String(net / 100n) + "." + String(net % 100n).padStart(2,"0") : "";

  return <details className="drawer-count">
    <summary>Calculate sales cash from the drawer</summary>
    <p>Use amounts from the same report period. Enter drawer transfers and payouts under cash removed.</p>
    <div className="drawer-count-fields">{labels.map((label,i) =>
      <label key={label}>{label} (BDT)
        <input type="text" inputMode="decimal" placeholder={i ? "0.00" : "Enter amount"}
          value={values[i]} onChange={e => setValues(values.map((v,j) => j === i ? e.target.value : v))}/>
      </label>)}</div>
    <p aria-live="polite">{valid ? "Calculated sales cash: BDT " + amount :
      net !== null ? "Check the amounts: calculated sales cash is negative." :
      values.some(v => v.trim()) ? "Enter closing cash and valid amounts with up to two decimal places." : ""}</p>
    <button type="button" disabled={!valid} onClick={() => apply(amount)}>Use calculated amount</button>
  </details>;
}
