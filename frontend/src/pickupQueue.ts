type Job = {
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

  return orders
    .filter(o =>
      o.tableNumber === null &&
      rank.includes(o.status) &&
      o.orderNumber.toLowerCase().includes(q) &&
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
