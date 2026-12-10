import { expect, it } from "vitest";
import { incomingValue } from "../src/SupplierPipeline";
it("counts remaining orders once and rounds each outstanding line to paisa",()=>{
  const order=(supplierId,items)=>({supplierId,supplierName:"Supplier",items});
  const line=(remainingQuantity,unitCost)=>({remainingQuantity,unitCost});
  const rows=incomingValue([order(1,[line("0.125","10.20"),line(2,5)]),
    order(1,[line(1,1)]),order(1,[line(0,50)]),order(2,[line(1,20)]),
    order(3,[line(1,"")])]);
  expect(rows.map(r=>[r.id,r.count,r.known?r.paisa:null])).toEqual([[2,1,2000n],[1,2,1228n],[3,1,null]]);
});
