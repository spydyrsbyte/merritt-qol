import { MODULE_ID } from "../settings.mjs";
import { isDue, pickKey, pickedItem, picksOf } from "./data.mjs";
import { PLACEHOLDER, WAITING, isWaiting, toggleWaiting } from "./waiting.mjs";

const TEMPLATE = `modules/${MODULE_ID}/templates/picks/placeholder.hbs`;
const MARKER = "merritt-qol-pick-marker";
const DEPTH = "--merritt-qol-pick-depth";
const renders = new WeakMap();

function placeholderLabel({ name, level, optional }) {
  const key = level ? "EmptyLevel" : "Empty";
  const label = game.i18n.format(`MERRITT_QOL.Picks.${key}`, { name: name || game.i18n.localize("MERRITT_QOL.Picks.Pick"), level });
  return optional ? game.i18n.format("MERRITT_QOL.Picks.Optional", { label }) : label;
}

async function pickEntries(parent, edit) {
  const rows = picksOf(parent).map((row) => ({ row, picked: pickedItem(parent, row) })).filter(({ row, picked }) => picked || isDue(parent, row));
  return Promise.all(rows.map(async ({ row, picked }) => {
    if (picked) return { row, picked };
    const html = await foundry.applications.handlebars.renderTemplate(TEMPLATE, { key: pickKey(parent, row), label: placeholderLabel(row), edit });
    return { row, html };
  }));
}

function itemRow(tab, id) {
  return tab.querySelector(`li.item[data-item-id="${id}"]`);
}

function placeholderRow(parent, parentRow, entry) {
  const holder = document.createElement("template");
  holder.innerHTML = entry.html.trim();
  const element = holder.content.firstElementChild;
  const name = element.querySelector(".item-name");
  for (const detail of Array.from(parentRow.querySelectorAll(":scope > .item-detail")).reverse()) {
    const column = document.createElement("div");
    column.className = detail.className;
    name.after(column);
  }
  element.classList.toggle(WAITING, isWaiting(element.dataset.pick));
  element.querySelector("[data-pick-open]")?.addEventListener("click", () => toggleWaiting(parent, entry.row));
  return element;
}

function mark(element, depth, last) {
  const marker = document.createElement("span");
  marker.className = MARKER;
  marker.style.setProperty(DEPTH, depth);
  marker.textContent = last ? "└" : "├";
  element.prepend(marker);
}

function placePicks(tab, parent, groups, depth) {
  const parentRow = itemRow(tab, parent.id);
  const entries = groups.get(parent.id);
  groups.delete(parent.id);
  const rows = entries.map((entry) => ({ picked: entry.picked, element: entry.picked ? itemRow(tab, entry.picked.id) : placeholderRow(parent, parentRow, entry) })).filter(({ element }) => element);
  let previous = parentRow;
  rows.forEach(({ picked, element }, index) => {
    mark(element, depth, index === rows.length - 1);
    previous.after(element);
    previous = picked && groups.has(picked.id) ? placePicks(tab, picked, groups, depth + 1) : element;
  });
  return previous;
}

async function injectPicks(sheet, element) {
  const tab = element.querySelector('.tab[data-tab="feats"]');
  if (!tab) return;
  const token = (renders.get(sheet) ?? 0) + 1;
  renders.set(sheet, token);
  const actor = sheet.actor;
  const parents = actor.items.filter((item) => picksOf(item).length);
  const edit = sheet.isEditable && sheet.isEdit;
  const entries = await Promise.all(parents.map((parent) => pickEntries(parent, edit)));
  if (renders.get(sheet) !== token || !tab.isConnected) return;
  for (const old of tab.querySelectorAll(`.${PLACEHOLDER}, .${MARKER}`)) old.remove();
  const groups = new Map(parents.map((parent, index) => [parent.id, entries[index]]).filter(([id]) => itemRow(tab, id)));
  const nested = new Set(Array.from(groups.values()).flat().map((entry) => entry.picked?.id));
  for (const parent of parents) {
    if (groups.has(parent.id) && !nested.has(parent.id)) placePicks(tab, parent, groups, 0);
  }
}

export function registerPickListing() {
  Hooks.on("renderCharacterSheetPF", injectPicks);
  Hooks.on("renderNPCSheetPF", injectPicks);
}
