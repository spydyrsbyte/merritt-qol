import { MODULE_ID } from "../settings.mjs";
import { sourceUuid, uniformUuid } from "../Archetypes/data.mjs";
import { NEEDS_FLAG, NEED_LISTS, needsOf } from "./needs.mjs";

function repeatMode(repeat) {
  if (repeat === true) return "always";
  return Array.isArray(repeat) ? "levels" : "never";
}

export function needsContext(item, editable) {
  const needs = needsOf(item);
  const mode = repeatMode(needs.repeat);
  const lists = NEED_LISTS.map((key) => ({
    key,
    label: `MERRITT_QOL.Picks.Needs.${key}`,
    entries: needs[key].map((uuid) => ({ uuid, name: fromUuidSync(uuid, { strict: false })?.name ?? uuid }))
  })).filter(({ entries }) => editable || entries.length);
  return {
    shown: editable || needs.level > 0 || mode !== "never" || lists.length > 0,
    filled: needs.level > 0 || mode !== "never" || lists.some(({ entries }) => entries.length),
    level: needs.level || null,
    mode,
    modes: Object.fromEntries(["never", "always", "levels"].map((key) => [key, `MERRITT_QOL.Picks.Repeat.${key}`])),
    levels: mode === "levels" ? needs.repeat : [],
    lists
  };
}

function saveNeeds(item, change) {
  const needs = foundry.utils.deepClone(needsOf(item));
  change(needs);
  return item.update({ flags: { [MODULE_ID]: { [NEEDS_FLAG]: needs } } });
}

function changeNeeds(needs, input) {
  const { need, needRepeat } = input.dataset;
  if (need === "level") needs.level = Number(input.value) || 0;
  else if (need === "repeat") needs.repeat = { never: false, always: true, levels: [1, 1] }[input.value];
  else if (needRepeat) needs.repeat[Number(needRepeat)] = Math.max(1, Number(input.value) || 1);
}

async function dropNeed(event, item, key) {
  const { type, uuid } = foundry.applications.ux.TextEditor.implementation.getDragEventData(event);
  if (type !== "Item" || !uuid) return;
  event.preventDefault();
  event.stopPropagation();
  const dropped = await fromUuid(uuid);
  const source = dropped?.actor ? sourceUuid(dropped) : uniformUuid(uuid);
  if (source) saveNeeds(item, (needs) => { if (!needs[key].includes(source)) needs[key].push(source); });
}

export function activateNeeds(body, item) {
  const block = body.querySelector("[data-needs]");
  if (!block) return;
  block.addEventListener("change", (event) => {
    event.stopPropagation();
    const input = event.target.closest("[data-need], [data-need-repeat]");
    if (input) saveNeeds(item, (needs) => changeNeeds(needs, input));
  });
  block.querySelector("[data-need-add]")?.addEventListener("click", () => saveNeeds(item, (needs) => needs.repeat.push(1)));
  block.querySelector("[data-need-remove]")?.addEventListener("click", () => saveNeeds(item, (needs) => needs.repeat.pop()));
  for (const list of block.querySelectorAll("[data-need-list]")) {
    const key = list.dataset.needList;
    list.addEventListener("drop", (event) => dropNeed(event, item, key));
    for (const button of list.querySelectorAll("[data-need-drop]")) {
      button.addEventListener("click", () => saveNeeds(item, (needs) => { needs[key] = needs[key].filter((uuid) => uuid !== button.dataset.needDrop); }));
    }
  }
}
