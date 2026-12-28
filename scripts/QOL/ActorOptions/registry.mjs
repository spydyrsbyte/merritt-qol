import { MODULE_ID } from "../settings.mjs";

export const ACTOR_TAB_HOOK = `${MODULE_ID}.registerActorTabs`;
export const TABS_SETTING = "actorTabList";
export const TABS_MENU = "actorTabsMenu";
export const DEFAULT_ACTOR_TYPES = ["character", "npc"];
const TAB_ID = /^[a-z][a-zA-Z0-9-]*$/;

const tabs = new Map();

export function registerActorTab({ id, label, icon = "fa-solid fa-puzzle-piece", template, context, onRender, enabledByDefault = true, actorTypes = DEFAULT_ACTOR_TYPES } = {}) {
  if (!TAB_ID.test(id ?? "")) throw new Error(`${MODULE_ID} | Invalid actor tab ID "${id}".`);
  if (tabs.has(id)) throw new Error(`${MODULE_ID} | Actor tab "${id}" is already registered.`);
  if (!template) throw new Error(`${MODULE_ID} | Actor tab "${id}" needs a template.`);
  tabs.set(id, { id, label: label || id, icon, template, context, onRender, enabledByDefault, actorTypes: new Set(actorTypes) });
}

export function registeredActorTab(id) {
  return tabs.get(id) ?? null;
}

export function defaultTabLayout() {
  return [...tabs.values()].map((tab) => ({ id: tab.id, enabled: tab.enabledByDefault }));
}

export function tabLayout() {
  const stored = game.settings.get(MODULE_ID, TABS_SETTING) ?? [];
  const layout = stored.filter((entry, index) => stored.findIndex((other) => other.id === entry.id) === index).map(({ id, enabled }) => ({ id, enabled }));
  const known = new Set(layout.map((entry) => entry.id));
  for (const entry of defaultTabLayout()) if (!known.has(entry.id)) layout.push(entry);
  return layout;
}

export function actorTabEnabled(id) {
  return tabs.has(id) && tabLayout().some((entry) => entry.id === id && entry.enabled);
}

export function actorTabs(actor) {
  return tabLayout().filter((entry) => entry.enabled).map((entry) => tabs.get(entry.id)).filter((tab) => tab?.actorTypes.has(actor.type));
}

function rerenderActorSheets() {
  for (const app of foundry.applications.instances.values()) {
    if (app.rendered && app.document instanceof Actor) app.render();
  }
}

function registerTabSettings() {
  const fields = foundry.data.fields;
  game.settings.register(MODULE_ID, TABS_SETTING, {
    scope: "user",
    config: false,
    type: new fields.ArrayField(new fields.SchemaField({
      id: new fields.StringField({ required: true, blank: false }),
      enabled: new fields.BooleanField({ initial: true })
    })),
    default: [],
    onChange: rerenderActorSheets
  });
}

export function registerActorTabs() {
  Hooks.callAll(ACTOR_TAB_HOOK, { register: registerActorTab, enabled: actorTabEnabled });
  registerTabSettings();
}
