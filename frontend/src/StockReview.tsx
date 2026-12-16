import { useState } from "react";

import { capacity } from "./RecipeCapacity";

import "./StockReview.css";

type Line =
  Parameters<typeof capacity>[0][number] & {
    foodId: number;
  };

type Props = {
  foods: {
    id: number;
    name: string;
  }[];

  lines: Line[];

  pick: (id: number) => void;
};

export default function StockReview({
  foods,
  lines,
  pick,
}: Props) {

  const [all, show] = useState(false);

  const rows = foods.map(f => {

    const recipe = lines.filter(
      x => x.foodId === f.id
    );

    const c = capacity(recipe);

    const issue =
      !recipe.length
        ? "Missing recipe"
        : !c
        ? "Check quantities"
        : c.servings === "0"
        ? "Cannot make one serving"
        : "";

    return {
      ...f,
      issue,
      c,
    };
  });

  const count = rows.filter(
    r => r.issue
  ).length;

  return (
    <section className="recipe-panel kdReview">

      <header>

        <h3>Menu stock review</h3>

        <button
          type="button"
          onClick={() => show(!all)}
        >
          {all ? "Issues only" : "Show all dishes"}
        </button>

      </header>

      <p role="status">
        {count} of {rows.length} dishes need attention
      </p>

      <small>
        Each estimate uses the same stock independently.
        Review availability before selling.
      </small>

      {rows
        .filter(r => all || r.issue)
        .map(r => (

          <article key={r.id}>

            <div>

              <strong>{r.name}</strong>

              {r.c && (
                <small>
                  Limited by {r.c.names.join(", ")}
                </small>
              )}

            </div>

            <span data-ok={!r.issue}>

              {r.issue || r.c?.servings + " servings"}

            </span>

            <button
              type="button"
              onClick={() => pick(r.id)}
            >
              Open recipe
            </button>

          </article>
        ))}

    </section>
  );
}
