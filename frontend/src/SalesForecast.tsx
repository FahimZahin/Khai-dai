type Day = { date: string; revenue: number | string };
const dayMs = 86400000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
const money = (value: number) => "৳" + value.toLocaleString("en-BD", { maximumFractionDigits: 0 });

export function forecast(rows: Day[], today: string) {
  const days = rows.filter(d => d.date < today).sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 3) return null;
  const times = days.map(d => Date.parse(d.date + "T00:00:00Z"));
  const sales = days.map(d => Number(d.revenue));
  if (days.some((d, i) => !Number.isFinite(times[i]) || !String(d.revenue ?? "").trim() ||
      !Number.isFinite(sales[i]) || (i > 0 && times[i] - times[i - 1] !== dayMs))) return null;

  let weekday = false;
  let error: number | null = null;
  if (sales.length >= 14) {
    const start = sales.length - 7;
    const baseline = mean(sales.slice(start - 7, start));
    const actual = sales.slice(start);
    const flatError = mean(actual.map(v => Math.abs(v - baseline)));
    const weeklyError = mean(actual.map((v, i) => Math.abs(v - sales[start - 7 + i])));
    weekday = weeklyError < flatError;
    error = Math.min(flatError, weeklyError);
  }
  const average = mean(sales.slice(-7));
  const last = times[times.length - 1];
  const week = Array.from({ length: 7 }, (_, i) => ({
    date: iso(last + (i + 1) * dayMs),
    value: weekday ? sales[sales.length - 7 + i] : average,
  }));
  return { week, weekday, error };
}

export default function SalesForecast({ rows }: { rows: Day[] }) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka",
    year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const today = ["year", "month", "day"].map(k => parts.find(p => p.type === k)?.value).join("-");
  const result = forecast(rows, today);
  return <section className="analytics-panel forecast-panel">
    <h2>Seven-day sales forecast</h2>
    {!result ? <p>Select at least three consecutive completed days with revenue data.</p> : <>
      <p>{result.week[0].date} to {result.week[6].date} · Estimated revenue: <strong>
        {money(result.week.reduce((sum, day) => sum + day.value, 0))}</strong></p>
      <p>{result.weekday ? "Based on the same weekdays last week." : "Based on the recent daily average."}
        {" "}{result.error === null ? "Select 14 completed days to compare methods." :
        "Last test week: average daily error " + money(result.error) + "."}</p>
      <details><summary>Daily estimates</summary><ul>{result.week.map(d =>
        <li key={d.date}><time dateTime={d.date}>{d.date}</time><strong>{money(d.value)}</strong></li>)}</ul></details>
    </>}
  </section>;
}
