import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from "obscenity";
const bad = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

export function checkName(raw: unknown): { name: string } | { error: string } {
  const name = typeof raw === "string" ? raw.normalize("NFKC").replace(/\s+/g, " ").trim() : "";
  if (name.length < 2 || name.length > 14) return { error: "Use 2 to 14 characters." };
  if (!/^[\p{L}\p{N} _.-]+$/u.test(name)) return { error: "Use letters, numbers and spaces." };
  if (bad.hasMatch(name) || bad.hasMatch(name.replace(/[ _.-]/g, ""))) return { error: "Pick a different name." };
  return { name };
}
