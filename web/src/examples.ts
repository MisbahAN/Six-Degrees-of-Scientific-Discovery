import type { ApiNode } from "./api";

const person = (id: string, label: string): ApiNode => ({
  id,
  label,
  type: "person",
  url: `https://www.wikidata.org/wiki/${id}`,
});
const field = (id: string, label: string): ApiNode => ({
  id,
  label,
  type: "field",
  url: `https://www.wikidata.org/wiki/${id}`,
});

// Pairs picked by hand because their shortest chain reads well. Checked against the 2026-12-23 graph.
// shortcut: ids are fixed, so a future rebuild could drop one; the e2e test traces each pair.
export const examples: { from: ApiNode; to: ApiNode }[] = [
  { from: person("Q937", "Albert Einstein"), to: person("Q7251", "Alan Turing") },
  { from: person("Q937", "Albert Einstein"), to: field("Q1063", "evolution") },
  { from: person("Q7186", "Marie Curie"), to: person("Q1035", "Charles Darwin") },
  { from: person("Q7186", "Marie Curie"), to: field("Q17995793", "quantum computing") },
];
