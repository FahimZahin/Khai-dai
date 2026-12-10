type Pickup = {id:number; shared:boolean; readySince?:string|null};

function readyTime(ticket: Pickup) {
  const time = Date.parse(ticket.readySince ?? "");
  return Number.isFinite(time) ? time : Infinity;
}

export function pickupPriority(a: Pickup, b: Pickup) {
  return Number(b.shared) - Number(a.shared) || readyTime(a) - readyTime(b) || a.id - b.id;
}

export function waitingLabel(ticket: Pickup, now: number) {
  const time = readyTime(ticket);
  if (!Number.isFinite(time)) return "Ready time unavailable";
  const minutes = Math.max(0, Math.floor((now-time)/60000));
  if (!minutes) return "Ready just now";
  if (minutes < 60) return "Waiting " + minutes + " min";
  return "Waiting " + Math.floor(minutes/60) + "h " + minutes%60 + "m";
}
