import { MODULE_ID } from "../settings.mjs";
import { actorTabs } from "./registry.mjs";

const OPTIONS_TAB = `${MODULE_ID}-options`;
const GROUP = "primary";
const TEMPLATE = `modules/${MODULE_ID}/templates/actor-options.hbs`;

const renders = new WeakMap();
const activeSubTabs = new WeakMap();

function editMode(sheet) {
  return sheet.isEditable && !sheet.isFragile && sheet.isEdit;
}

function nextToken(sheet) {
  const token = (renders.get(sheet) ?? 0) + 1;
  renders.set(sheet, token);
  return token;
}

function removeOptionsTab(sheet, nav) {
  nav.querySelector(`[data-tab="${OPTIONS_TAB}"]`)?.remove();
  nav.parentElement.querySelector(`.tab[data-group="${GROUP}"][data-tab="${OPTIONS_TAB}"]`)?.remove();
  if (sheet.tabGroups[GROUP] !== OPTIONS_TAB) return;
  const first = nav.querySelector("[data-tab]")?.dataset.tab;
  if (first) sheet.changeTab(first, GROUP, { force: true });
}

function optionsLink(nav) {
  let link = nav.querySelector(`[data-tab="${OPTIONS_TAB}"]`);
  if (link) return link;
  link = document.createElement("a");
  link.className = "item merritt-qol-options-link";
  link.dataset.tab = OPTIONS_TAB;
  link.dataset.group = GROUP;
  link.dataset.action = "tab";
  link.dataset.tooltip = "MERRITT_QOL.ActorOptions.Title";
  link.innerHTML = `<i class="fa-solid fa-gear" inert></i>`;
  nav.append(link);
  return link;
}

async function subTabContexts(sheet) {
  const actor = sheet.actor;
  const list = actorTabs(actor);
  const active = list.some((tab) => tab.id === activeSubTabs.get(sheet)) ? activeSubTabs.get(sheet) : list[0]?.id;
  return Promise.all(list.map(async (tab) => {
    const data = await tab.context?.({ actor, sheet, editable: sheet.isEditable }) ?? {};
    return {
      id: tab.id,
      label: game.i18n.localize(tab.label),
      icon: tab.icon,
      active: tab.id === active,
      html: await foundry.applications.handlebars.renderTemplate(tab.template, data)
    };
  }));
}

function showSubTab(sheet, section, id) {
  activeSubTabs.set(sheet, id);
  for (const element of section.querySelectorAll("[data-merritt-qol-sub-tab]")) element.classList.toggle("active", element.dataset.merrittQolSubTab === id);
}

function activateSection(sheet, section) {
  const actor = sheet.actor;
  for (const link of section.querySelectorAll("nav [data-merritt-qol-sub-tab]")) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      showSubTab(sheet, section, link.dataset.merrittQolSubTab);
    });
  }
  for (const tab of actorTabs(actor)) {
    const panel = section.querySelector(`.merritt-qol-sub-tab-content[data-merritt-qol-sub-tab="${tab.id}"] .merritt-qol-sub-tab-body`);
    if (panel) tab.onRender?.(panel, { actor, sheet, editable: sheet.isEditable });
  }
}

async function injectOptionsTab(sheet, element) {
  const nav = element.querySelector(`nav.sheet-navigation[data-group="${GROUP}"]`);
  if (!nav) return;
  const token = nextToken(sheet);
  if (!editMode(sheet) || !actorTabs(sheet.actor).length) {
    removeOptionsTab(sheet, nav);
    return;
  }
  const subTabs = await subTabContexts(sheet);
  const html = await foundry.applications.handlebars.renderTemplate(TEMPLATE, { tabId: OPTIONS_TAB, group: GROUP, subTabs });
  if (renders.get(sheet) !== token || !nav.isConnected) return;
  const active = sheet.tabGroups[GROUP] === OPTIONS_TAB;
  optionsLink(nav).classList.toggle("active", active);
  const holder = document.createElement("template");
  holder.innerHTML = html.trim();
  const section = holder.content.firstElementChild;
  section.classList.toggle("active", active);
  const existing = nav.parentElement.querySelector(`.tab[data-group="${GROUP}"][data-tab="${OPTIONS_TAB}"]`);
  if (existing) existing.replaceWith(section);
  else nav.parentElement.append(section);
  if (active) {
    for (const other of nav.querySelectorAll(`[data-tab]:not([data-tab="${OPTIONS_TAB}"])`)) other.classList.remove("active");
    for (const other of nav.parentElement.querySelectorAll(`.tab[data-group="${GROUP}"]:not([data-tab="${OPTIONS_TAB}"])`)) other.classList.remove("active");
  }
  activateSection(sheet, section);
}

export function registerActorOptionsTab() {
  Hooks.on("renderCharacterSheetPF", injectOptionsTab);
  Hooks.on("renderNPCSheetPF", injectOptionsTab);
}
