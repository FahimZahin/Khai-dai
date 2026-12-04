import { useState } from "react";
import "./ArrivalHours.css";

export type HourlyArrival = {hour: number; groups: number; guests: number};
type Measure = "guests" | "groups";

function hourLabel(hour: number) {
  return `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`;
}

export default function ArrivalHours({hours}: {hours?: HourlyArrival[]}) {
  const [measure, setMeasure] = useState<Measure>("guests");
  const [showAll, setShowAll] = useState(false);
  const rows = hours ?? [];
  const active = rows.filter(row => row.groups > 0);
  const shown = showAll ? rows : active;
  const maximum = Math.max(0, ...rows.map(row => row[measure]));
  const peaks = maximum > 0 ? rows.filter(row => row[measure] === maximum) : [];

  return <section className="analytics-panel arrival-hours" aria-labelledby="arrival-hours-title">
    <header className="arrival-hours-heading">
      <div>
        <h2 id="arrival-hours-title">Peak arrival hours</h2>
        <p>Confirmed and completed bookings by scheduled start hour, across the selected dates.</p>
      </div>
      <div className="arrival-hours-toggle" role="group" aria-label="Rank arrival hours by">
        {(["guests", "groups"] as const).map(key =>
          <button key={key} type="button" aria-pressed={measure === key}
            onClick={() => setMeasure(key)}>{key === "guests" ? "Guests" : "Groups"}</button>
        )}
      </div>
    </header>

    {!hours ? <p className="analytics-empty">Hourly arrivals are unavailable in this report.</p>
      : !active.length ? <p className="analytics-empty">No confirmed or completed bookings in this period.</p>
      : <>
        <p className="arrival-hours-peak" aria-live="polite">
          <strong>{peaks.map(row => hourLabel(row.hour)).join(", ")}</strong>
          {" · "}{maximum} {measure === "guests" ? (maximum === 1 ? "guest" : "guests")
            : (maximum === 1 ? "group" : "groups")}
          {peaks.length > 1 ? " in each peak hour" : " in the peak hour"}
        </p>
        <ul className="arrival-hours-list" aria-label="Scheduled arrivals by hour">
          {shown.map(row => <li key={row.hour}>
            <span>{hourLabel(row.hour)}</span>
            <span className="arrival-hours-track" aria-hidden="true">
              <span style={{width: `${row[measure] / maximum * 100}%`}} />
            </span>
            <strong>{row[measure]}</strong>
          </li>)}
        </ul>
        {active.length < rows.length && <button type="button" className="arrival-hours-expand"
          aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>
          {showAll ? "Show booked hours only" : "Show all 24 hours"}
        </button>}
      </>}
  </section>;
}