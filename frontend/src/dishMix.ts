import type { SoldDish } from "./dishMetrics";

export function dishMix(items: SoldDish[]) {
  const sold = items.filter(d => d.quantitySold > 0);
  if (sold.length < 2) return null;
  const units = sold.map(d => d.quantitySold).sort((a,b) => a-b);
  const middle = Math.floor(units.length/2);
  const median = (units[middle] + units[Math.floor((units.length-1)/2)]) / 2;
  const cents = (d: SoldDish) => Math.round(Number(d.sales)*100);
  const total = sold.reduce((sum,d) => sum+cents(d),0);
  const servings = units.reduce((a,b) => a+b,0);
  const groups = [
    {label:"Higher volume, higher spend", names:[] as string[]},
    {label:"Higher volume, lower spend", names:[] as string[]},
    {label:"Lower volume, higher spend", names:[] as string[]},
    {label:"Lower volume, lower spend", names:[] as string[]},
  ];
  for (const d of sold) {
    const volume = d.quantitySold >= median;
    const spend = cents(d)*servings >= total*d.quantitySold;
    groups[(volume ? 0 : 2)+(spend ? 0 : 1)].names.push(d.foodName);
  }
  for (const group of groups) group.names.sort((a,b) => a.localeCompare(b));
  return {median, average:total/servings/100, groups};
}
