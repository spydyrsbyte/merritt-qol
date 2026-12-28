const ATTACK_ITEM_TYPES = new Set(["attack", "weapon"]);
const CONFIRM_SHARE = 0.6;
const BODY_SLOTS = Object.freeze({ head: 1, headband: 1, eyes: 1, shoulders: 1, neck: 1, chest: 1, body: 1, belt: 1, wrists: 1, hands: 1, ring: 2, feet: 1 });
export const WEALTH_GROUPS = Object.freeze(["weapons", "armor", "ability", "utility"]);

export function characterLevel(actor) {
  return Math.max(actor.system.attributes?.hd?.total ?? 0, 1);
}

function averageRoll(formula, rollData) {
  const roll = Roll.defaultImplementation;
  const max = roll.safeRollSync(formula, rollData, undefined, undefined, { maximize: true })?.total ?? 0;
  const min = roll.safeRollSync(formula, rollData, undefined, undefined, { minimize: true })?.total ?? 0;
  return (max + min) / 2;
}

function changeTotal(action) {
  if (action.isHealing) return 0;
  const changes = [...(action.damageSources ?? [])].filter((change) => {
    change.safeEvaluate?.(action.actor);
    return change.operator !== "set";
  });
  let total = pf1.utils.changes.getHighestChanges(changes).reduce((sum, change) => sum + (Number(change.value) || 0), 0);
  const enhancement = action.enhancementBonus ?? 0;
  if (enhancement > 0) total += enhancement;
  if (action.item.system.isBroken) total -= 2;
  return total;
}

function abilityDamage(action, rollData) {
  const actionData = rollData.action ?? {};
  const ability = rollData.abilities?.[actionData.ability?.damage];
  if (!ability) return 0;
  const max = actionData.ability?.max ?? Infinity;
  if (ability.mod < 0) return Math.min(max, ability.mod);
  const held = actionData.held || rollData.item?.held || "1h";
  const natural = action.item.subType === "natural";
  const multiplier = actionData.ability?.damageMult ?? (natural ? null : pf1.config.abilityDamageHeldMultipliers[held]) ?? 1;
  return Math.floor(Math.min(max, ability.mod) * multiplier);
}

export function averageHitDamage(action) {
  if (!action.hasDamage) return 0;
  const rollData = action.getRollData();
  rollData.critMult = 1;
  const formulas = [...(action.damage.parts ?? []), ...(action.damage.nonCritParts ?? [])].map((part) => part.formula).filter(Boolean);
  const dice = formulas.reduce((sum, formula) => sum + averageRoll(formula, rollData), 0);
  return dice + changeTotal(action) + abilityDamage(action, rollData);
}

function hitChance(bonus, armorClass) {
  return Math.min(Math.max((21 - (armorClass - bonus)) / 20, 0.05), 0.95);
}

export function expectedDamage({ bonuses, damage, critRange, critMult }, armorClass) {
  const threat = critRange ? (21 - critRange) / 20 : 0;
  return bonuses.reduce((sum, bonus) => {
    const hit = hitChance(bonus, armorClass);
    const crit = Math.min(threat, hit);
    return sum + damage * (hit - crit) + damage * (1 - CONFIRM_SHARE) * crit + damage * critMult * CONFIRM_SHARE * crit;
  }, 0);
}

export function attackActions(actor) {
  const entries = [];
  for (const item of actor.items) {
    if (!ATTACK_ITEM_TYPES.has(item.type) || item.isActive === false) continue;
    const actions = [...(item.actions ?? [])].filter((action) => action.hasAttack);
    for (const action of actions) {
      const rollData = action.getRollData();
      const attacks = action.getAttacks({ full: true, resolve: true, conditionals: true, bonuses: true, rollData });
      const bonuses = attacks.map((attack) => attack.bonus).filter(Number.isFinite);
      if (!bonuses.length) continue;
      entries.push({
        label: actions.length > 1 ? `${item.name}: ${action.name}` : item.name,
        bonuses,
        damage: averageHitDamage(action),
        critRange: action.critRange,
        critMult: action.ability?.critMult ?? 2
      });
    }
  }
  return entries;
}

export function armorClass(actor) {
  return actor.system.attributes?.ac?.normal?.total ?? 0;
}

export function savingThrows(actor) {
  return Object.entries(actor.system.attributes?.savingThrows ?? {}).map(([id, save]) => ({
    id,
    label: game.i18n.localize(pf1.config.savingThrows[id]?.label ?? id),
    total: save.total ?? 0
  }));
}

export function spellbookDCs(actor) {
  const books = new Map();
  for (const item of actor.items) {
    if (item.type !== "spell") continue;
    for (const action of item.actions ?? []) {
      if (!action.hasSave) continue;
      const dc = action.getDC();
      const key = item.system.profile;
      if (!books.has(key) || books.get(key).dc < dc) books.set(key, { key, dc, spell: item.name });
    }
  }
  const names = new Map(actor.itemTypes.spellcasting.map((profile) => [profile.system.identifier, profile.name]));
  return [...books.values()].map((entry) => ({ ...entry, label: names.get(entry.key) || entry.key }));
}

export function rankedSkills(actor) {
  const skills = [];
  for (const id of actor.skills?.keys() ?? []) {
    const skill = actor.getSkillInfo(id);
    if (skill?.rank > 0) skills.push({ id, label: skill.fullName ?? id, mod: skill.mod ?? 0 });
  }
  return skills.sort((a, b) => a.label.localeCompare(b.label, game.i18n.lang));
}

export function startingWealth(actor) {
  for (const item of actor.items) {
    if (item.type !== "class" || !["base", "npc"].includes(item.subType) || !item.system.wealth) continue;
    const rollData = item.getRollData();
    const roll = Roll.defaultImplementation;
    const min = roll.safeRollSync(item.system.wealth, rollData, undefined, undefined, { minimize: true })?.total ?? 0;
    const max = roll.safeRollSync(item.system.wealth, rollData, undefined, undefined, { maximize: true })?.total ?? 0;
    return Math.floor((min + max) / 2);
  }
  return null;
}

function standardRate() {
  const currency = pf1.config.currency;
  return currency.standardRate || currency.rate[currency.standard] || 1;
}

function itemValue(item) {
  let total = item.system.getValue({ recursive: false }) ?? 0;
  if (typeof item.system.getCurrency === "function") total += item.system.getCurrency();
  return total;
}

function physicalItems(actor) {
  return actor.items.filter((item) => item.system.isPhysical === true);
}

export function currentWealth(actor) {
  const coins = actor.system.getCurrency({ pool: "normal" }) + actor.system.getCurrency({ pool: "weightless" });
  const items = physicalItems(actor).reduce((sum, item) => sum + itemValue(item), 0);
  return (coins + items) / standardRate();
}

function enhancesAbility(item) {
  for (const change of item.changes ?? item.system.changes ?? []) {
    if (change.type === "enh" && pf1.config.buffTargets[change.target]?.category === "ability") return true;
  }
  return false;
}

function wealthGroup(item) {
  if (item.type === "weapon" || (item.type === "loot" && item.subType === "ammo")) return "weapons";
  if (item.type === "equipment" && ["armor", "shield"].includes(item.subType)) return "armor";
  if (enhancesAbility(item)) return "ability";
  return "utility";
}

export function wealthDistribution(actor) {
  const totals = Object.fromEntries(WEALTH_GROUPS.map((group) => [group, 0]));
  for (const item of physicalItems(actor)) totals[wealthGroup(item)] += itemValue(item) / standardRate();
  return totals;
}

export function emptySlots(actor) {
  const open = { ...BODY_SLOTS };
  for (const item of actor.items) {
    if (item.type !== "equipment" || item.subType !== "wondrous" || !item.system.equipped) continue;
    const slot = item.system.slot;
    if (open[slot] > 0) open[slot] -= 1;
  }
  return Object.entries(open).flatMap(([slot, count]) => Array(count).fill(slot));
}
