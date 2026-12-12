type Job = { parcelPhone?:string|null;
  tableNumber: number | null;
  orderNumber: string;
  status: string;
  createdAt: string;
  paymentStatus: string;
};

const rank = [
  "READY",
  "PENDING",
  "ACCEPTED",
  "PREPARING"
];

export function pickupQueue<T extends Job>(
  orders: T[],
  query = "",
  paidOnly = false
) {
  const q = query.trim().toLowerCase();

  const phone = q
    .replace(/[ ()-]/g,"")
    .replace(/^[+]88/,"");

  return orders
    .filter(o =>
      o.tableNumber === null &&
      rank.includes(o.status) &&
      (
      o.orderNumber.toLowerCase().includes(q) ||
      (
        /^01[3-9][0-9]{8}$/.test(phone) &&
        o.parcelPhone?.replace(/^[+]88/,"") === phone
      )
    ) &&
      (
        !paidOnly ||
        (
          o.status === "READY" &&
          o.paymentStatus === "PAID"
        )
      )
    )
    .sort((a,b) =>
      rank.indexOf(a.status) - rank.indexOf(b.status) ||
      Date.parse(a.createdAt) - Date.parse(b.createdAt)
    );
}

export function ageMinutes(
  created: string,
  now = Date.now()
) {
  return Math.max(
    0,
    Math.floor((now - Date.parse(created)) / 60000)
  );
}
