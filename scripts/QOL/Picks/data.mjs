import { MODULE_ID } from "../settings.mjs";
import { archetypesOf, classByTag, classLevel, sourceUuid } from "../Archetypes/data.mjs";

export const PICKS_FLAG = "picks";
export const PICK_FLAG = "pick";
export const PICK_TYPE = "feat";
const PACK_UUID = /^Compendium\.([^.]+\.[^.]+)\./;

export function picksOf(item) {
  if (item.type !== PICK_TYPE) return [];
  return [...(item.getFlag(MODULE_ID, PICKS_FLAG) ?? [])].sort((a, b) => (a.level || 0) - (b.level || 0));
}

export function pickKey(parent, row) {
  return `${parent.uuid}.${row.id}`;
}

export function pickedItem(parent, row) {
  return parent.actor?.items.find((item) => {
    const pick = item.getFlag(MODULE_ID, PICK_FLAG);
    return pick?.parent === parent.id && pick.row === row.id;
  }) ?? null;
}

export function rowById(actor, parentId, rowId) {
  const parent = actor.items.get(parentId);
  const row = parent && picksOf(parent).find((entry) => entry.id === rowId);
  return row ? { parent, row } : null;
}

export function pickOf(item) {
  const pick = item.getFlag(MODULE_ID, PICK_FLAG);
  return pick && item.actor ? rowById(item.actor, pick.parent, pick.row) : null;
}

function levelOfClass(item) {
  const cls = classByTag(item.actor, item.system.class);
  return cls ? classLevel(cls) : null;
}

export function pickLevel(parent, row) {
  if (row.level) return row.level;
  const own = pickOf(parent);
  return own ? pickLevel(own.parent, own.row) : levelOfClass(parent) ?? Infinity;
}

function takenLevel(item) {
  const own = pickOf(item);
  return own ? pickLevel(own.parent, own.row) : 0;
}

function isFirstCopy(item) {
  const uuid = sourceUuid(item);
  const copies = item.actor.items.filter((other) => other.system.class === item.system.class && sourceUuid(other) === uuid);
  return copies.sort((a, b) => takenLevel(a) - takenLevel(b) || a.id.localeCompare(b.id))[0] === item;
}

export function isReplacedPick(parent, row) {
  const uuid = sourceUuid(parent);
  return archetypesOf(parent.actor, parent.system.class).some((archetype) => archetype.system.replacedFeatures.some((entry) => entry.pick === row.id && entry.uuid === uuid));
}

export function isDue(parent, row) {
  if (isReplacedPick(parent, row) || (row.once && !isFirstCopy(parent))) return false;
  if (!row.level) return true;
  const level = levelOfClass(parent);
  return level !== null && row.level <= level;
}

function packOf(uuid) {
  return PACK_UUID.exec(uuid ?? "")?.[1] ?? "";
}

export function filterValues(entry, uuid = entry.uuid) {
  const pack = packOf(uuid);
  return {
    tag: Array.from(entry.system?.tags ?? []),
    class: Array.from(entry.system?.associations?.classes ?? []).flat(),
    pack: pack ? [pack] : []
  };
}

export function activeFilters(row) {
  return Object.fromEntries(Object.entries(row.filters ?? {}).filter(([, values]) => values?.length));
}

export function matches(item, row) {
  if (item.type !== PICK_TYPE) return false;
  const values = filterValues(item, sourceUuid(item));
  const { tag = [], ...others } = activeFilters(row);
  return tag.every((entry) => values.tag.includes(entry)) && Object.entries(others).every(([key, chosen]) => chosen.some((entry) => values[key]?.includes(entry)));
}
