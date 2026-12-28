import { MODULE_ID } from "../settings.mjs";
import { sourceUuid, uniformUuid } from "../Archetypes/data.mjs";
import { PICK_TYPE, pickOf } from "./data.mjs";
import { claimPick } from "./waiting.mjs";

const TOKENS_FLAG = "tokens";
const TOKEN = /%[a-zA-Z]+%/g;

function givingPick(item) {
  const uuid = sourceUuid(item);
  if (!uuid) return null;
  for (const other of item.actor.items) {
    if (!other.system.links?.supplements?.some((link) => link.uuid && uniformUuid(link.uuid) === uuid)) continue;
    const found = pickOf(other);
    if (found) return found;
  }
  return null;
}

function withoutSupplements(item, names) {
  const links = item._source.system.links?.supplements ?? [];
  const kept = links.filter((link) => !names.some((name) => link.name?.startsWith(name)));
  if (kept.length !== links.length) item.updateSource({ system: { links: { supplements: kept } } });
}

function rewrite(item, change) {
  const { description, links, ...system } = item.toObject().system;
  item.updateSource({ system: JSON.parse(change(JSON.stringify(system))), flags: JSON.parse(change(JSON.stringify(item.toObject().flags))) });
}

function swapAbilities(item, swaps) {
  const pattern = new RegExp(`(@abilities\\.|"(?:attack|damage)":")(${Object.keys(swaps).join("|")})\\b`, "g");
  rewrite(item, (source) => source.replace(pattern, (match, before, ability) => before + swaps[ability]));
}

function fillTokens(item) {
  const used = new Set(JSON.stringify(item._source.system).match(TOKEN) ?? []);
  if (!used.size) return;
  const known = new Map([...item.actor.items].flatMap((other) => other.getFlag(MODULE_ID, TOKENS_FLAG) ?? []).map(({ token, text }) => [token, text]));
  if (![...used].some((token) => known.has(token))) return;
  const fill = (source) => source.replace(TOKEN, (token) => known.get(token) ?? token);
  const { value } = item._source.system.description;
  rewrite(item, fill);
  item.updateSource({ system: { description: { value: fill(value) } } });
}

function adaptItem(item) {
  if (item.type !== PICK_TYPE || !item.actor) return;
  const filled = claimPick(item);
  if (filled?.row.without?.length) withoutSupplements(item, filled.row.without);
  const swaps = (filled ?? givingPick(item))?.row.swaps;
  if (swaps) swapAbilities(item, swaps);
  fillTokens(item);
}

export function registerAdapting() {
  Hooks.on("preCreateItem", adaptItem);
}
