import assert from "node:assert/strict";
import test from "node:test";
import { closedSite, formatAmount, formatQty, parseAmount, partKcal, perServing, readNutrition, readUrl, siteName, toDraft, youtubeId } from "@/lib/recipes";

test("amounts are read from the ways people write them", () => {
  assert.deepEqual(parseAmount("1 1/2 tbsp"), { qty: 1.5, unit: "tbsp" });
  assert.deepEqual(parseAmount("1½ tbsp"), { qty: 1.5, unit: "tbsp" });
  assert.deepEqual(parseAmount("½"), { qty: 0.5, unit: "" });
  assert.deepEqual(parseAmount("3/4 tsp"), { qty: 0.75, unit: "tsp" });
  assert.deepEqual(parseAmount("680g"), { qty: 680, unit: "g" });
  assert.deepEqual(parseAmount("0.25 tsp"), { qty: 0.25, unit: "tsp" });
  assert.deepEqual(parseAmount(""), { qty: null, unit: "" });
});

test("ranges and words are kept as written", () => {
  for (const t of ["2-3 cloves", "2 to 3 cloves", "2 – 3", "to taste", "1/0 cup"]) assert.deepEqual(parseAmount(t), { qty: null, unit: t });
});

test("amounts survive being shown and read back", () => {
  for (const qty of [0.05, 0.5, 1, 1.5, 2.25, 1 / 3, 19, 300]) {
    const { qty: back } = parseAmount(formatAmount({ qty, unit: "g", name: "x" }));
    assert.ok(back !== null && Math.abs(back - qty) < 0.03, `${qty} came back as ${back}`);
  }
});

test("scaling gives measurable amounts", () => {
  assert.equal(formatAmount({ qty: 3, unit: "tbsp", name: "oil" }, 0.5), "1½ tbsp");
  assert.equal(formatAmount({ qty: 680, unit: "g", name: "chicken" }, 1.5), "1020 g");
  assert.equal(formatAmount({ qty: null, unit: "to taste", name: "salt" }, 2), "to taste");
  assert.equal(formatAmount({ qty: 0.5, unit: "", name: "lemon" }, 1.25), "⅔");
  assert.equal(formatAmount({ qty: 2, unit: "", name: "onions" }, 0.49), "1");
  assert.equal(formatAmount({ qty: 1.5, unit: "kg", name: "potatoes" }, 1.25), "1.9 kg");
  assert.equal(formatQty(0.999), "1");
});

test("links", () => {
  assert.equal(readUrl("Watch this https://youtu.be/dQw4w9WgXcQ?si=x now"), "https://youtu.be/dQw4w9WgXcQ?si=x");
  assert.equal(readUrl("example.com/dal"), "https://example.com/dal");
  assert.equal(readUrl("javascript:alert(1)"), null);
  assert.equal(readUrl("chicken rice"), null);
  for (const u of ["https://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share", "https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=3"]) assert.equal(youtubeId(u), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://notyoutube.com/watch?v=dQw4w9WgXcQ"), null);
  assert.equal(closedSite("https://www.instagram.com/reel/abc/"), "Instagram");
  assert.equal(closedSite("https://myinstagram.com/"), null);
  assert.equal(siteName("https://www.example.com/x"), "example.com");
});

const answer = {
  isRecipe: true,
  title: "Dal",
  creator: "@cook",
  serves: 4,
  prepMinutes: null,
  cookMinutes: 20,
  tags: ["Vegan", "Nonsense"],
  ingredientGroups: [{ name: "", ingredients: [{ quantity: 200, unit: "g", name: "toor dal" }, { quantity: null, unit: "", name: "salt" }, { quantity: 1, unit: "", name: "" }] }],
  steps: ["Boil.", " "],
  wholeDish: { kcal: 800, proteinG: 48, carbsG: 120, fatG: 10 },
  dishFile: 1,
  dishSecond: 12,
};

test("the AI's answer is checked, and what wasn't said stays empty", () => {
  const { draft, photo } = toDraft(JSON.stringify(answer));
  assert.equal(draft.by, "cook");
  assert.equal(draft.prep, null);
  assert.deepEqual(draft.tags, ["Vegan"]);
  assert.deepEqual(draft.parts[0].items, [{ qty: 200, unit: "g", name: "toor dal" }, { qty: null, unit: "", name: "salt" }]);
  assert.deepEqual(draft.steps, ["Boil."]);
  assert.deepEqual(photo, { file: 0, second: 12 });
  assert.deepEqual(perServing(draft), { kcal: 200, protein: 12, carbs: 30, fat: 3 });
  // servings not said: still shown, for the whole dish
  assert.deepEqual(perServing({ ...draft, serves: null }), { kcal: 800, protein: 48, carbs: 120, fat: 10 });
});

test("something that isn't a recipe is refused", () => {
  assert.throws(() => toDraft(JSON.stringify({ ...answer, isRecipe: false })), /couldn't find a recipe/);
  assert.throws(() => toDraft("not json"), /readable/);
  assert.throws(() => toDraft("null"), /couldn't find a recipe/);
});

test("each ingredient's calories add up to the headline", () => {
  const withKcal = { ...answer, ingredientGroups: [{ name: "", ingredients: [{ quantity: 200, unit: "g", name: "toor dal", kcal: 680 }, { quantity: 1, unit: "tbsp", name: "ghee", kcal: 112 }, { quantity: null, unit: "", name: "salt", kcal: 0 }] }] };
  const { draft } = toDraft(JSON.stringify(withKcal));
  assert.equal(draft.total!.kcal, 792);
  assert.deepEqual(draft.parts[0].items.map((i) => partKcal(draft, [i])), [170, 28, 0]);
  assert.equal(partKcal(draft, draft.parts[0].items), perServing(draft)!.kcal);
});

test("calories worked out later go to the right ingredient, or not at all", () => {
  const item = (name: string) => ({ qty: 1, unit: "", name });
  const parts = [{ name: "A", items: [item("x"), item("y")] }, { name: "B", items: [item("z")] }];
  const wholeDish = { kcal: 999, proteinG: 1, carbsG: 1, fatG: 1 };
  const out = readNutrition(JSON.stringify({ ingredients: [{ number: 3, kcal: 30 }, { number: 1, kcal: 10 }, { number: 2, kcal: 20 }], wholeDish }), parts);
  assert.deepEqual(out.parts.flatMap((p) => p.items.map((i) => i.kcal)), [10, 20, 30]);
  assert.equal(out.total.kcal, 60);
  assert.throws(() => readNutrition(JSON.stringify({ ingredients: [{ number: 1, kcal: 10 }], wholeDish }), parts), /worked out/);
});
