import { useEffect, useState } from "react";

type Metric = "revenue" | "reservations" | "guests";
type Amount = number | string;

type Report = {
  fromDate: string;
  toDate: string;
  totalRevenue: Amount;
  totalReservations: number;
  totalGuests: number;
  dailyRevenue: {date: string; revenue: Amount}[];
  dailyReservations: {date: string; reservationCount: number; guestCount: number}[];
};

type Props = {data: Report; apiBase: string; adminKey: string; reportUpdated: number};

const metrics: {key: Metric; label: string}[] = [
  {key: "revenue", label: "Revenue"},
  {key: "reservations", label: "Reservations"},
  {key: "guests", label: "Guests"},
];

const dayMs = 86400000;
const shortDate = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", timeZone: "UTC"
});
const money = new Intl.NumberFormat("en-BD", {maximumFractionDigits: 2});
const count = new Intl.NumberFormat("en-BD");
const dateOf = (iso: string) => new Date(`${iso}T00:00:00Z`);
const dateLabel = (iso: string) => shortDate.format(dateOf(iso));
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0,10);

function previousPeriod(from: string, to: string) {
  const start = dateOf(from).getTime();
  const length = dateOf(to).getTime() - start + dayMs;
  return {from: isoDay(start - length), to: isoDay(start - dayMs)};
}

function total(report: Report, metric: Metric) {
  if (metric === "revenue") return Number(report.totalRevenue);
  return metric === "reservations" ? report.totalReservations : report.totalGuests;
}

function format(value: number, metric: Metric) {
  return metric === "revenue" ? `৳${money.format(value)}` : count.format(value);
}

export default function AnalyticsPerformance({data, apiBase, adminKey, reportUpdated}: Props) {
  const [metric, setMetric] = useState<Metric>("revenue");
  const [selected, setSelected] = useState<number | null>(null);
  const [compare, setCompare] = useState(false);
  const [previous, setPrevious] = useState<Report | null>(null);
  const [comparisonError, setComparisonError] = useState(false);
  const [retry, setRetry] = useState(0);

  const period = previousPeriod(data.fromDate, data.toDate);

  useEffect(() => {
    if (!compare) return;
    const controller = new AbortController();

    async function load() {
      setPrevious(null);
      setComparisonError(false);
      try {
        const params = new URLSearchParams({from: period.from, to: period.to});
        const response = await fetch(`${apiBase}/api/admin/analytics?${params}`, {
          headers: {"X-Admin-Key": adminKey, Accept: "application/json"},
          cache: "no-store", signal: controller.signal
        });
        if (!response.ok) throw new Error();
        const result: Report = await response.json();
        if (result.fromDate !== period.from || result.toDate !== period.to) throw new Error();
        if (!controller.signal.aborted) setPrevious(result);
      } catch {
        if (!controller.signal.aborted) setComparisonError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [compare, apiBase, adminKey, period.from, period.to, reportUpdated, retry]);

  const points = metric === "revenue"
    ? data.dailyRevenue.map(d => ({date: d.date, value: Number(d.revenue)}))
    : data.dailyReservations.map(d => ({
        date: d.date, value: metric === "guests" ? d.guestCount : d.reservationCount
      }));
  const n = points.length;
  const index = Math.min(selected ?? Math.max(n - 1, 0), Math.max(n - 1, 0));
  const current = points[index];
  const highest = Math.max(0, ...points.map(p => p.value));
  const scale = highest || 1;
  const x = (i: number) => n <= 1 ? 500 : 12 + 976 * i / (n - 1);
  const y = (amount: number) => 156 - 142 * amount / scale;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const area = n > 1 ? `${line} L${x(n-1)},156 L${x(0)},156 Z` : "";
  const amount = total(data, metric);
  const prior = previous ? total(previous, metric) : null;
  const delta = prior === null ? null : amount - prior;
  const percent = prior !== null && prior > 0 && delta !== null ? delta / prior * 100 : null;
  const metricLabel = metrics.find(m => m.key === metric)!.label;
  const rangeLabel = `${dateLabel(data.fromDate)} – ${dateLabel(data.toDate)}`;

  return <section className="bi-performance" data-metric={metric} aria-label="Performance trends">
    <header className="bi-heading">
      <div><h2>Performance overview</h2><p>{rangeLabel} · {data.toDate.slice(0,4)}</p></div>
      <div className="bi-tabs" role="group" aria-label="Chart metric">
        {metrics.map(m => <button key={m.key} type="button"
          aria-pressed={metric === m.key} onClick={() => setMetric(m.key)}>{m.label}</button>)}
      </div>
    </header>

    <div className="bi-overview">
      <div className="bi-value">
        <span>{metric === "revenue" ? "Paid food-order revenue" :
          metric === "reservations" ? "Scheduled reservations" : "Guests on scheduled bookings"}</span>
        <strong>{format(amount, metric)}</strong>
      </div>
      <button className="bi-compare" type="button" aria-pressed={compare}
        onClick={() => setCompare(c => !c)}>
        {compare ? "Hide comparison" : "Compare previous period"}
      </button>
    </div>

    {compare && <div className="bi-comparison" role="status">
      {comparisonError ? <>Comparison unavailable. <button type="button"
        onClick={() => setRetry(r => r + 1)}>Retry</button></>
        : prior === null || delta === null ? "Loading previous period…"
        : <>
          <strong>{delta > 0 ? "+" : delta < 0 ? "−" : ""}{format(Math.abs(delta),metric)}
            {percent !== null && ` (${percent > 0 ? "+" : ""}${percent.toFixed(1)}%)`}
          </strong>
          <span>Previous period: {format(prior,metric)} · {period.from} to {period.to}</span>
        </>}
    </div>}

    {current ? <>
      <div className="bi-chart-layout">
        <div className="bi-axis" aria-hidden="true">
          <span>{format(scale, metric)}</span><span>0</span>
        </div>
        <svg className="bi-plot" viewBox="0 0 1000 164" preserveAspectRatio="none"
          role="img" aria-label={`${metricLabel} by day, ${rangeLabel}. Use the day selector for exact values.`}
          onPointerMove={e => {
            if (n <= 1) return;
            const bounds = e.currentTarget.getBoundingClientRect();
            const px = (e.clientX - bounds.left) / bounds.width * 1000;
            setSelected(Math.max(0, Math.min(n - 1, Math.round((px - 12) / 976 * (n - 1)))));
          }}>
          {[14,61,109,156].map(v => <line key={v} x1="0" x2="1000" y1={v} y2={v}
            className="bi-gridline" vectorEffect="non-scaling-stroke" />)}
          {area && <path d={area} className="bi-area" />}
          <path d={line} className="bi-line" vectorEffect="non-scaling-stroke" />
          <line x1={x(index)} x2={x(index)} y1="8" y2="156" className="bi-crosshair"
            vectorEffect="non-scaling-stroke" />
          <circle cx={x(index)} cy={y(current.value)} r="4" className="bi-point" />
        </svg>
      </div>
      <div className="bi-inspector">
        <label htmlFor="bi-day">Inspect day</label>
        <input id="bi-day" type="range" min="0" max={Math.max(n-1,0)}
          value={index} disabled={n === 1}
          aria-valuetext={`${current.date}, ${format(current.value,metric)}`}
          onChange={e => setSelected(Number(e.target.value))} />
        <output htmlFor="bi-day">{dateLabel(current.date)} · <strong>{format(current.value,metric)}</strong></output>
      </div>
    </> : <p className="bi-no-data">No daily records for this period.</p>}
  </section>;
}