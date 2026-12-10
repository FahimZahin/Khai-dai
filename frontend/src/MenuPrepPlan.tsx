import { useState } from "react";
import { quantity, thousandths } from "./RecipeCapacity";

type Recipe = {foodId:number; ingredientId:number; ingredientName:string; unit:string;
  quantityPerServing:number|string; currentStock:number|string; ingredientActive:boolean};
type Food = {id:number; name:string};

export function planMenu(foods:Food[], recipes:Recipe[], targets:Record<number,string>) {
  const totals = new Map<number,{name:string;unit:string;needed:bigint;stock:bigint;active:boolean}>();
  for (const food of foods) {
    const input = targets[food.id]?.trim();
    if (!input || input === "0") continue;
    if (!/^[1-9]\d*$/.test(input)) return {error:"Enter whole servings for "+food.name, totals};
    const lines = recipes.filter(r => r.foodId === food.id);
    if (!lines.length) return {error:"Configure the recipe for "+food.name, totals};
    for (const r of lines) {
      const portion = thousandths(r.quantityPerServing), stock = thousandths(r.currentStock);
      if (portion === null || portion === 0n || stock === null) return {error:"Check quantities for "+r.ingredientName, totals};
      const row = totals.get(r.ingredientId) ?? {name:r.ingredientName,unit:r.unit,needed:0n,stock,active:r.ingredientActive};
      if (row.unit !== r.unit || row.stock !== stock || row.active !== r.ingredientActive)
        return {error:"Refresh inconsistent stock for "+row.name, totals};
      row.needed += portion * BigInt(input);
      totals.set(r.ingredientId,row);
    }
  }
  return {error:"",totals};
}

export default function MenuPrepPlan({foods,recipes}:{foods:Food[];recipes:Recipe[]}) {
  const [targets,setTargets] = useState<Record<number,string>>({});
  const {error,totals} = planMenu(foods,recipes,targets);
  return <details className="recipe-panel"><summary>Plan several dishes together</summary>
    <p>Enter servings per dish to check shared stock.</p>
    {foods.map(f=><label key={f.id} style={{display:"block"}}>{f.name} servings <input
      inputMode="numeric" placeholder="0" value={targets[f.id] ?? ""}
      onChange={e=>setTargets({...targets,[f.id]:e.target.value})}/></label>)}
    {error ? <p role="status">{error}</p> : totals.size > 0 &&
      <div className="recipe-table-wrapper"><table className="recipe-table">
        <thead><tr><th>Ingredient</th><th>Required</th><th>On hand</th><th>Shortage</th></tr></thead>
        <tbody>{[...totals].map(([id,r])=><tr key={id}><th scope="row">{r.name}{!r.active && " (inactive)"}</th>
          <td>{quantity(r.needed)} {r.unit}</td><td>{quantity(r.stock)} {r.unit}</td>
          <td>{quantity(r.needed > r.stock ? r.needed-r.stock : 0n)} {r.unit}</td></tr>)}</tbody>
      </table></div>}
  </details>;
}
