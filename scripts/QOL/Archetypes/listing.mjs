import { MODULE_ID } from "../settings.mjs";
import { ARCHETYPE_TYPE, archetypesOf, classByTag } from "./data.mjs";
import { activatePicker, archetypeChoices } from "./picker.mjs";

const TAB_ID = `${MODULE_ID}-archetypes`;
const GROUP = "primary";
const TAB_TEMPLATE = `modules/${MODULE_ID}/templates/archetype/class-tab.hbs`;
const ROWS_TEMPLATE = `modules/${MODULE_ID}/templates/archetype/actor-rows.hbs`;
const renders = new WeakMap();

function nextToken(sheet) {
  const token = (renders.get(sheet) ?? 0) + 1;
  renders.set(sheet, token);
  return token;
}

function archetypeEntry(item) {
  return {
    id: item.id,
    uuid: item.uuid,
    name: item.name,
    img: item.img,
    features: item.system.features.map((row) => ({ level: row.level, lost: row.lost.name, gained: row.gained.name })).sort((a, b) => a.level - b.level)
  };
}

function htmlElement(html) {
  const holder = document.createElement("template");
  holder.innerHTML = html.trim();
  return holder.content;
}

async function injectClassTab(sheet, element) {
  const nav = element.querySelector(`nav.sheet-navigation[data-group="${GROUP}"]`);
  const actor = sheet.item.actor;
  if (!nav || !actor) return;
  const token = nextToken(sheet);
  const archetypes = archetypesOf(actor, sheet.item.system.tag).map(archetypeEntry);
  const choices = sheet.isEditable ? await archetypeChoices(sheet.item) : [];
  const html = await foundry.applications.handlebars.renderTemplate(TAB_TEMPLATE, { tabId: TAB_ID, group: GROUP, archetypes, choices, editable: sheet.isEditable });
  if (renders.get(sheet) !== token || !nav.isConnected) return;
  const active = sheet.tabGroups[GROUP] === TAB_ID;
  let link = nav.querySelector(`[data-tab="${TAB_ID}"]`);
  if (!link) {
    link = document.createElement("a");
    link.className = "item";
    Object.assign(link.dataset, { tab: TAB_ID, group: GROUP, action: "tab" });
    link.textContent = game.i18n.localize("MERRITT_QOL.Archetypes.Many");
    nav.append(link);
  }
  link.classList.toggle("active", active);
  const section = htmlElement(html).firstElementChild;
  section.classList.toggle("active", active);
  nav.parentElement.querySelector(`.tab[data-group="${GROUP}"][data-tab="${TAB_ID}"]`)?.remove();
  nav.parentElement.append(section);
  if (active) {
    for (const other of nav.parentElement.querySelectorAll(`[data-group="${GROUP}"][data-tab]:not([data-tab="${TAB_ID}"])`)) other.classList.remove("active");
  }
  activatePicker(section, actor);
  for (const button of section.querySelectorAll("[data-archetype-delete]")) {
    button.addEventListener("click", () => actor.items.get(button.dataset.archetypeDelete)?.deleteDialog());
  }
}

async function injectActorRows(sheet, element) {
  const body = element.querySelector(".classes-body");
  if (!body) return;
  const token = nextToken(sheet);
  const actor = sheet.actor;
  const groups = await Promise.all(actor.items.filter((item) => item.type === "class").map(async (cls) => {
    const archetypes = archetypesOf(actor, cls.system.tag).map(archetypeEntry);
    if (!archetypes.length) return null;
    return { id: cls.id, html: await foundry.applications.handlebars.renderTemplate(ROWS_TEMPLATE, { archetypes, edit: sheet.isEditable && sheet.isEdit }) };
  }));
  if (renders.get(sheet) !== token || !body.isConnected) return;
  for (const row of body.querySelectorAll(".merritt-qol-archetype-row")) row.remove();
  for (const group of groups) {
    if (group) body.querySelector(`.item[data-item-id="${group.id}"]`)?.after(htmlElement(group.html));
  }
}

function rerenderClassSheet(item) {
  const actor = item.actor;
  if (!actor || item.type !== ARCHETYPE_TYPE) return;
  const cls = classByTag(actor, item.system.class);
  if (cls?.sheet?.rendered) cls.sheet.render();
}

export function registerArchetypeListing() {
  Hooks.on("renderClassSheetPF", injectClassTab);
  Hooks.on("renderCharacterSheetPF", injectActorRows);
  Hooks.on("renderNPCSheetPF", injectActorRows);
  for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, rerenderClassSheet);
}
