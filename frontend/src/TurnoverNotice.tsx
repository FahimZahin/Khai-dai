export default function TurnoverNotice({ end, now }: { end: string; now: number }) {
  // Spring supplies restaurant-local times. Preserve any explicit offset.
  const zoned = /(?:Z|[+-]\d{2}:\d{2})$/i.test(end) ? end : end + "+06:00";
  const remaining = Date.parse(zoned) - now;
  if (!Number.isFinite(remaining) || remaining > 15 * 60000) return null;
  const minutes = Math.ceil(Math.abs(remaining) / 60000);
  let label = "Scheduled end now";
  if (remaining > 0) label = "Scheduled end in " + minutes + " min";
  if (remaining < 0) label = "Past scheduled end";
  if (remaining <= -60000) label += " by " + Math.floor(-remaining / 60000) + " min";
  return <small className="mr-arrived">{label}</small>;
}
