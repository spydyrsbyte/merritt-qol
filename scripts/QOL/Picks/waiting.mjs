import { MODULE_ID } from "../settings.mjs";
import { sourceUuid } from "../Archetypes/data.mjs";
import { PICK_FLAG, activeFilters, isDue, isReplacedPick, matches, pickKey, pickOf, pickedItem, rowById } from "./data.mjs";
import { openTo } from "./needs.mjs";

export const PLACEHOLDER = "merritt-qol-pick-empty";
export const WAITING = "waiting";

let waiting = null;

export function isWaiting(key) {
  return waiting?.key === key;
}

export function waitingAccepts() {
  return waiting?.accepts ?? null;
}

function showWaiting() {
  for (const app of foundry.applications.instances.values()) {
    for (const row of app.element?.querySelectorAll(`.${PLACEHOLDER}`) ?? []) row.classList.toggle(WAITING, isWaiting(row.dataset.pick));
  }
}

function stopWaiting() {
  if (!waiting) return;
  waiting = null;
  showWaiting();
}

export async function toggleWaiting(parent, row) {
  const key = pickKey(parent, row);
  if (isWaiting(key)) return stopWaiting();
  waiting = { key, actor: parent.actor.uuid, parent: parent.id, row: row.id, accepts: openTo(parent, row) };
  showWaiting();
  await pf1.applications.compendiums.feats.render({ force: true, focus: true, filters: activeFilters(row) });
}

function fillWaiting(item) {
  if (!waiting || item.actor?.uuid !== waiting.actor) return null;
  const found = rowById(item.actor, waiting.parent, waiting.row);
  if (!found || !isDue(found.parent, found.row) || pickedItem(found.parent, found.row)) {
    stopWaiting();
    return null;
  }
  const { parent, row } = found;
  if (!matches(item, row) || !openTo(parent, row)(item, sourceUuid(item))) return null;
  const update = { flags: { [MODULE_ID]: { [PICK_FLAG]: { parent: parent.id, row: row.id } } } };
  if (item.system.subType === "classFeat" && parent.system.class) update.system = { class: parent.system.class };
  item.updateSource(update);
  stopWaiting();
  return found;
}

export function claimPick(item) {
  const claimed = item.getFlag(MODULE_ID, PICK_FLAG);
  const found = claimed ? pickOf(item) : null;
  if (found && !isReplacedPick(found.parent, found.row) && !pickedItem(found.parent, found.row)) return null;
  const filled = fillWaiting(item);
  if (!filled && claimed) item.updateSource({ flags: { [MODULE_ID]: { [PICK_FLAG]: new foundry.data.operators.ForcedDeletion() } } });
  return filled;
}

async function linkPick(item, options, userId) {
  if (userId !== game.user.id || !item.actor) return;
  const parent = item.actor.items.get(item.getFlag(MODULE_ID, PICK_FLAG)?.parent);
  if (!parent || (parent.system.links?.children ?? []).some((link) => link.uuid.endsWith(`Item.${item.id}`))) return;
  await parent.createItemLink("children", item);
}

export function registerWaiting() {
  Hooks.on("createItem", linkPick);
  Hooks.on("closeFeatBrowser", stopWaiting);
}
