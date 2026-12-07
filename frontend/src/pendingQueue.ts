type Ticket = { id: number; status: string; createdAt: string };

export function pendingQueue<T extends Ticket>(orders: T[]): T[] {
  const timestamp = (order: Ticket) => {
    const time = Date.parse(order.createdAt);
    return Number.isFinite(time) ? time : Infinity;
  };
  return orders.filter(order => order.status === "PENDING")
    .sort((a, b) => timestamp(a) - timestamp(b) || a.id - b.id);
}
