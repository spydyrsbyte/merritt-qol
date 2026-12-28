import { REQUIRED_COIN, smallestCoinWorth } from "./data.mjs";

const HOLDING_PATHS = ["currency", "altCurrency"];

function currentWorth() {
  const { rate, base } = pf1.config.currency;
  return { ...rate, [base]: 1 };
}

function convertedCounts(holding, removed, oldWorth, coins) {
  const newWorth = smallestCoinWorth(coins);
  const oldTotal = removed.reduce((sum, key) => sum + (holding[key] ?? 0) * oldWorth[key], 0);
  let remaining = Math.floor((oldTotal / oldWorth[REQUIRED_COIN]) * newWorth[REQUIRED_COIN]);
  const counts = {};
  for (const coin of coins) {
    const count = Math.floor(remaining / newWorth[coin.key]);
    if (count) counts[coin.key] = count;
    remaining -= count * newWorth[coin.key];
  }
  return counts;
}

function holdingUpdate(source, removed, oldWorth, coins) {
  const update = {};
  for (const path of HOLDING_PATHS) {
    const holding = source?.[path];
    if (!holding || !removed.some((key) => key in holding)) continue;
    for (const [key, count] of Object.entries(convertedCounts(holding, removed, oldWorth, coins))) update[`system.${path}.${key}`] = (holding[key] ?? 0) + count;
    for (const key of removed) if (key in holding) update[`system.${path}.${key}`] = _del;
  }
  return foundry.utils.isEmpty(update) ? null : update;
}

function itemUpdates(items, removed, oldWorth, coins) {
  return items.map((item) => {
    const update = holdingUpdate(item._source?.system ?? item.system, removed, oldWorth, coins);
    return update && { _id: item._id, ...update };
  }).filter(Boolean);
}

async function collectHoldings(removed, oldWorth, coins) {
  const changes = [];
  const lockedPacks = [];
  const addActor = (actor, label) => {
    const update = holdingUpdate(actor._source.system, removed, oldWorth, coins);
    const items = itemUpdates(actor.items.contents.map((item) => item._source), removed, oldWorth, coins);
    if (update || items.length) changes.push({ label, apply: async () => {
      if (update) await actor.update(update);
      if (items.length) await actor.updateEmbeddedDocuments("Item", items);
    } });
  };
  for (const actor of game.actors) addActor(actor, actor.name);
  const worldItems = itemUpdates(game.items.contents.map((item) => item._source), removed, oldWorth, coins);
  if (worldItems.length) changes.push({ label: game.i18n.localize("DOCUMENT.Items"), count: worldItems.length, apply: () => Item.updateDocuments(worldItems) });
  for (const scene of game.scenes) {
    for (const token of scene.tokens) {
      if (token.actorLink || !token.actor) continue;
      const delta = token.delta?._source;
      const update = holdingUpdate(delta?.system, removed, oldWorth, coins);
      const items = itemUpdates(delta?.items ?? [], removed, oldWorth, coins);
      if (update || items.length) changes.push({ label: `${token.name} (${scene.name})`, apply: async () => {
        if (update) await token.actor.update(update);
        if (items.length) await token.actor.updateEmbeddedDocuments("Item", items);
      } });
    }
  }
  for (const pack of game.packs) {
    if (pack.metadata.packageType !== "world" || pack.documentName !== "Actor") continue;
    const before = changes.length;
    for (const actor of await pack.getDocuments()) addActor(actor, `${actor.name} (${pack.metadata.label})`);
    if (pack.locked && changes.length > before) {
      lockedPacks.push(pack.metadata.label);
      changes.length = before;
    }
  }
  return { changes, lockedPacks };
}

function holdingList(changes) {
  const names = changes.map((change) => change.count ? `${change.label} (${change.count})` : change.label);
  return `<ul>${names.map((name) => `<li>${foundry.utils.escapeHTML(name)}</li>`).join("")}</ul>`;
}

export async function convertRemovedCoins(removed, coins) {
  if (!removed.length) return true;
  const { changes, lockedPacks } = await collectHoldings(removed, currentWorth(), coins);
  if (lockedPacks.length) {
    ui.notifications.error("MERRITT_QOL.Coins.Remove.Locked", { format: { packs: lockedPacks.join(", ") } });
    return false;
  }
  if (!changes.length) return true;
  const confirmed = await foundry.applications.api.DialogV2.confirm({
    window: { title: "MERRITT_QOL.Coins.Remove.Title" },
    content: `<p>${game.i18n.format("MERRITT_QOL.Coins.Remove.Content", { coins: removed.join(", "), count: changes.length })}</p>${holdingList(changes)}`
  });
  if (!confirmed) return false;
  for (const change of changes) await change.apply();
  return true;
}
