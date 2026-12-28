import { MODULE_ID } from "../settings.mjs";
import { sourceUuid } from "../Archetypes/data.mjs";
import { PICK_TYPE, filterValues, pickLevel } from "./data.mjs";

export const NEEDS_FLAG = "needs";
export const NEEDS_FIELD = `flags.${MODULE_ID}.${NEEDS_FLAG}`;
export const NEED_LISTS = ["requires", "any", "not"];

export function needsOf(entry) {
  const needs = foundry.utils.getProperty(entry, NEEDS_FIELD) ?? {};
  return { level: needs.level || 0, repeat: needs.repeat ?? false, ...Object.fromEntries(NEED_LISTS.map((key) => [key, needs[key] ?? []])) };
}

function canRepeat(repeat, taken) {
  if (!taken || repeat === true) return true;
  return Array.isArray(repeat) && taken < repeat.length;
}

function repeatLevel(repeat, taken) {
  return Array.isArray(repeat) ? repeat[taken] ?? 0 : 0;
}

export function openTo(parent, row) {
  const { actor } = parent;
  const level = pickLevel(parent, row);
  const parentClasses = filterValues(parent).class;
  const owned = new Set();
  const taken = new Map();
  for (const item of actor.items) {
    const uuid = sourceUuid(item);
    if (!uuid) continue;
    owned.add(uuid);
    if (item.type !== PICK_TYPE || (item.system.class && item.system.class !== parent.system.class)) continue;
    taken.set(uuid, (taken.get(uuid) ?? 0) + 1);
  }
  return (entry, uuid) => {
    const needs = needsOf(entry);
    const limit = row.upTo && !filterValues(entry).class.some((name) => parentClasses.includes(name)) ? row.upTo : level;
    const count = taken.get(uuid) ?? 0;
    if (Math.max(needs.level, repeatLevel(needs.repeat, count)) > limit || !canRepeat(needs.repeat, count)) return false;
    if (row.free) return true;
    if (needs.not.some((other) => owned.has(other))) return false;
    return needs.requires.every((other) => owned.has(other)) && (!needs.any.length || needs.any.some((other) => owned.has(other)));
  };
}
