import {it,expect} from "vitest";
import {
  pickupQueue,
  ageMinutes
} from "../src/pickupQueue";

const a = {
  orderNumber:"KD-A",
  tableNumber:null,
  status:"READY",
  paymentStatus:"PAID",
  createdAt:"2026-12-12T10:00:00Z"
};

const b = {
  ...a,
  orderNumber:"KD-B",
  paymentStatus:"CASH_DUE",
  createdAt:"2026-12-12T09:00:00Z"
};

it("prioritizes ready parcels oldest first without changing the input",()=>{
  const c = {
    ...a,
    status:"PREPARING"
  };

  const rows = [c,a,b];

  expect(pickupQueue(rows)).toEqual([b,a,c]);
  expect(rows[0]).toBe(c);
});

it("excludes tables and closed or unverified orders",()=>{
  expect(
    pickupQueue([
      {...a,tableNumber:3},
      ...[
        "CANCELLED",
        "SERVED",
        "REJECTED",
        "AWAITING_PAYMENT"
      ].map(status=>({...a,status}))
    ])
  ).toEqual([]);
});

it("filters by order number and paid readiness",()=>{
  expect(
    pickupQueue([a,b]," kd-b ")
  ).toEqual([b]);

  expect(
    pickupQueue(
      [a,b,{...a,status:"PENDING"}],
      "",
      true
    )
  ).toEqual([a]);

  expect(
    ageMinutes(
      a.createdAt,
      Date.parse(b.createdAt)
    )
  ).toBe(0);

  expect(
    ageMinutes(
      b.createdAt,
      Date.parse(a.createdAt)
    )
  ).toBe(60);
});
