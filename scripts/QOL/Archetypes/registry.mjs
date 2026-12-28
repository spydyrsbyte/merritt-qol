import { MODULE_ID } from "../settings.mjs";

export const ARCHETYPE_TAB_HOOK = `${MODULE_ID}.registerArchetypeTabs`;
export const ARCHETYPE_SHEET_TABS = ["description", "features", "details", "changes", "advanced"];
const RESERVED_IDS = new Set([...ARCHETYPE_SHEET_TABS, "main", "header", "sidebar", "links", "contents"]);
const TAB_ID = /^[a-z][a-zA-Z0-9-]*$/;

const tabs = new Map();

export function registerArchetypeTab({ id, label, template, context, onRender } = {}) {
  if (!TAB_ID.test(id ?? "") || RESERVED_IDS.has(id)) throw new Error(`${MODULE_ID} | Invalid archetype tab ID "${id}".`);
  if (tabs.has(id)) throw new Error(`${MODULE_ID} | Archetype tab "${id}" is already registered.`);
  if (!template) throw new Error(`${MODULE_ID} | Archetype tab "${id}" needs a template.`);
  tabs.set(id, { id, label: label || id, template, context, onRender });
}

export function archetypeTabs() {
  return [...tabs.values()];
}

export function archetypeTab(id) {
  return tabs.get(id) ?? null;
}

export function collectArchetypeTabs() {
  Hooks.callAll(ARCHETYPE_TAB_HOOK, { register: registerArchetypeTab });
}
