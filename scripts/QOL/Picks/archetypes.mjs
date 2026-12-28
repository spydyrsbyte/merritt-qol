import { MODULE_ID } from "../settings.mjs";
import { PICK_FLAG, isReplacedPick, pickedItem, picksOf, rowById } from "./data.mjs";

function storedPick(data) {
  return data.flags[MODULE_ID][PICK_FLAG];
}

function pickData(item) {
  const data = item.toObject();
  if (data.system.links) delete data.system.links.children;
  return data;
}

function withNestedPicks(item) {
  const nested = picksOf(item).map((row) => pickedItem(item, row)).filter(Boolean);
  return [item, ...nested.flatMap(withNestedPicks)];
}

export function replacedPicks(cls) {
  const items = cls.actor.items.filter((item) => item.system.class === cls.system.tag)
    .flatMap((parent) => picksOf(parent).filter((row) => isReplacedPick(parent, row)).map((row) => pickedItem(parent, row)))
    .filter(Boolean);
  const all = [...new Set(items.flatMap(withNestedPicks))];
  return { ids: all.map((item) => item.id), picks: all.map(pickData) };
}

export async function restorePicks(actor, stored) {
  const remaining = [];
  for (const data of stored) {
    const { parent: parentId, row: rowId } = storedPick(data);
    const found = rowById(actor, parentId, rowId);
    if (found && isReplacedPick(found.parent, found.row)) remaining.push(data);
    else if (!found && remaining.some((entry) => entry._id === parentId)) remaining.push(data);
    else if (found && !pickedItem(found.parent, found.row) && !actor.items.has(data._id)) await actor.createEmbeddedDocuments("Item", [data], { keepId: true });
  }
  return remaining;
}
