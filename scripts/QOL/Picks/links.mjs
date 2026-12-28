import { MODULE_ID } from "../settings.mjs";
import { PICKS_FLAG, PICK_TYPE, filterValues, picksOf } from "./data.mjs";
import { activateNeeds, needsContext } from "./needs-form.mjs";

const TEMPLATE = `modules/${MODULE_ID}/templates/picks/link-rows.hbs`;
const ROWS = "merritt-qol-pick-rows";
const INDEX_FIELDS = ["system.tags", "system.associations.classes"];
const FILTERS = { tag: "PF1.Tag.many", class: "PF1.ClassPlural", pack: "PF1.Compendium.one" };
const TOGGLES = ["optional", "free", "once"];
const renders = new WeakMap();

function feats(pack) {
  return pack.documentName === "Item" && pack.visible && pack.index.some((entry) => entry.type === PICK_TYPE);
}

function valueLabel(key, value) {
  return key === "pack" ? game.i18n.localize(game.packs.get(value)?.metadata.label ?? value) : value;
}

async function knownValues() {
  const indexes = await Promise.all(game.packs.filter(feats).map((pack) => pack.getIndex({ fields: INDEX_FIELDS })));
  const known = Object.fromEntries(Object.keys(FILTERS).map((key) => [key, new Set()]));
  for (const entry of [...game.items, ...indexes.flatMap((index) => index.contents)]) {
    if (entry.type !== PICK_TYPE) continue;
    for (const [key, values] of Object.entries(filterValues(entry))) values.forEach((value) => known[key].add(value));
  }
  return known;
}

function swapLabels(swaps) {
  const label = (ability) => game.i18n.localize(pf1.config.abilities[ability] ?? ability);
  return Object.entries(swaps ?? {}).map(([from, to]) => game.i18n.format("MERRITT_QOL.Picks.Swap", { from: label(from), to: label(to) }));
}

function rowContext(row, known) {
  const filters = Object.entries(FILTERS).map(([key, label]) => {
    const chosen = row.filters?.[key] ?? [];
    const options = [...new Set([...known?.[key] ?? [], ...chosen])].map((value) => ({ value, label: valueLabel(key, value), selected: chosen.includes(value) }))
      .sort((a, b) => pf1.utils.i18n.sortCollator.compare(a.label, b.label));
    return { key, label, chosen: chosen.map((value) => valueLabel(key, value)).join(", "), options };
  });
  const notes = [...swapLabels(row.swaps), ...(row.without ?? []).map((name) => game.i18n.format("MERRITT_QOL.Picks.Without", { name }))];
  return {
    id: row.id,
    level: row.level,
    name: row.name ?? "",
    upTo: row.upTo,
    filters,
    toggles: TOGGLES.map((key) => ({ key, label: `MERRITT_QOL.Picks.Toggles.${key}`, checked: !!row[key] })),
    notes
  };
}

function savePicks(item, change) {
  const picks = foundry.utils.deepClone(item.getFlag(MODULE_ID, PICKS_FLAG) ?? []);
  return item.update({ flags: { [MODULE_ID]: { [PICKS_FLAG]: change(picks) } } });
}

function saveRow(item, id, change) {
  return savePicks(item, (picks) => {
    const row = picks.find((entry) => entry.id === id);
    if (row) change(row);
    return picks;
  });
}

function changeRow(row, input) {
  const { pickFilter, pickToggle, pickNumber } = input.dataset;
  if (pickFilter) row.filters = { ...row.filters, [pickFilter]: Array.from(input.value) };
  else if (pickToggle) row[pickToggle] = input.checked;
  else if (pickNumber) row[pickNumber] = Number(input.value) || null;
  else if ("pickName" in input.dataset) row.name = input.value.trim();
}

function activateRows(body, item) {
  body.addEventListener("change", (event) => {
    event.stopPropagation();
    const id = event.target.closest("[data-pick-row]")?.dataset.pickRow;
    const input = event.target.closest("[data-pick-filter], [data-pick-toggle], [data-pick-number], [data-pick-name]");
    if (id && input) saveRow(item, id, (row) => changeRow(row, input));
  });
  body.querySelector("[data-pick-add]").addEventListener("click", () => {
    savePicks(item, (picks) => [...picks, { id: foundry.utils.randomID(), level: null, filters: { tag: [], class: [], pack: [] } }]);
  });
  for (const button of body.querySelectorAll("[data-pick-delete]")) {
    button.addEventListener("click", () => savePicks(item, (picks) => picks.filter((row) => row.id !== button.dataset.pickDelete)));
  }
  activateNeeds(body, item);
}

async function injectPickRows(sheet, element) {
  const item = sheet.item;
  const table = element.querySelector('.tab[data-tab="supplements"] table.item-links');
  if (!table || item.type !== PICK_TYPE) return;
  const token = (renders.get(sheet) ?? 0) + 1;
  renders.set(sheet, token);
  const editable = sheet.isEditable;
  const picks = picksOf(item);
  const known = editable && picks.length ? await knownValues() : null;
  const html = await foundry.applications.handlebars.renderTemplate(TEMPLATE, {
    editable,
    rows: picks.map((row) => rowContext(row, known)),
    needs: needsContext(item, editable)
  });
  if (renders.get(sheet) !== token || !table.isConnected) return;
  const old = table.querySelector(`.${ROWS}`);
  const wasOpen = old?.querySelector("details")?.open;
  old?.remove();
  const empty = table.querySelector("tbody p.placeholder")?.closest("tr");
  if (empty) empty.hidden = picks.length > 0;
  const holder = document.createElement("template");
  holder.innerHTML = html.trim();
  const body = holder.content.firstElementChild;
  if (wasOpen) body.querySelector("details")?.setAttribute("open", "");
  if (editable) activateRows(body, item);
  table.append(body);
}

export function registerPickLinks() {
  Hooks.on("renderItemSheetPF", injectPickRows);
}
