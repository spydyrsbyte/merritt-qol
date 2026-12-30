import { MODULE_ID } from "../settings.mjs";

export const LANGUAGES_SETTING = "languages";
export const LANGUAGES_MENU = "languagesMenu";
export const OUTCOMES = Object.freeze({ keep: "keep", forget: "forget", replace: "replace" });

let pf1Languages = {};

export function storedLanguages() {
  const { base = null, renamed = {}, added = [], removed = [] } = game.settings.get(MODULE_ID, LANGUAGES_SETTING) ?? {};
  return { base, renamed, added, removed };
}

function labelsOf(languages) {
  return Object.fromEntries(languages.map(({ key, name }) => [key, name]));
}

function baseLabels(base) {
  return base ? labelsOf(base.languages) : pf1Languages;
}

export function applyLanguages({ base, renamed, added, removed }) {
  pf1Languages = { ...pf1.config.languages };
  const languages = { ...baseLabels(base) };
  for (const [key, name] of Object.entries(renamed)) if (Object.hasOwn(languages, key)) languages[key] = name;
  Object.assign(languages, labelsOf(added));
  for (const { key } of removed) delete languages[key];
  pf1.config.languages = languages;
}

function localized(labels) {
  return Object.entries(labels).map(([key, label]) => ({ key, name: game.i18n.localize(label) }));
}

export function pf1DefaultLanguages() {
  return localized(pf1Languages);
}

export function defaultLanguages({ base, added }) {
  const labels = baseLabels(base);
  const own = new Set(added.map(({ key }) => key));
  const others = Object.entries(pf1.config.languages).filter(([key]) => !Object.hasOwn(labels, key) && !Object.hasOwn(pf1Languages, key) && !own.has(key));
  return localized({ ...labels, ...Object.fromEntries(others) });
}

export function removedLanguages({ base, added, removed }) {
  if (!base) return removed;
  const listed = new Set([...base.languages, ...added, ...removed].map(({ key }) => key));
  const replaced = Object.entries(pf1Languages).filter(([key]) => !listed.has(key));
  return [...removed, ...replaced.map(([key, name]) => ({ key, name, outcome: OUTCOMES.keep, replacement: "" }))];
}

export function sameName(a, b) {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

export function languageKey(name, taken) {
  const base = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "") || "language";
  let key = base;
  for (let count = 2; taken.has(key); count++) key = `${base}${count}`;
  return key;
}

export function languageProblems(languages) {
  const problems = [];
  const seen = new Set();
  for (const name of languages.map((language) => language.name)) {
    const compared = name.toLowerCase();
    if (!name) problems.push({ key: "MERRITT_QOL.Languages.Problems.Name" });
    else if (seen.has(compared)) problems.push({ key: "MERRITT_QOL.Languages.Problems.Duplicate", data: { name } });
    seen.add(compared);
  }
  return problems;
}
