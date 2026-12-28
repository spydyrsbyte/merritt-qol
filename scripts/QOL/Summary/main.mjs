import { MODULE_ID } from "../settings.mjs";
import { ACTOR_TAB_HOOK } from "../ActorOptions/registry.mjs";
import { TIERS, WEALTH_BY_LEVEL, benchmarkLevel, benchmarks, tierOf, wealthThresholds } from "./data.mjs";
import { WEALTH_GROUPS, armorClass, attackActions, characterLevel, currentWealth, emptySlots, expectedDamage, rankedSkills, savingThrows, spellbookDCs, startingWealth, wealthDistribution } from "./stats.mjs";

const TAB_ID = "summary";
const TEMPLATE = `modules/${MODULE_ID}/templates/summary.hbs`;
const LANG = "MERRITT_QOL.Summary";

function signed(number) {
  return number < 0 ? `${number}` : `+${number}`;
}

function decimal(number) {
  return Number.isInteger(number) ? `${number}` : number.toFixed(1);
}

function wealthText(number) {
  const value = Math.round(number).toLocaleString(game.i18n.lang);
  return game.i18n.format(`PF1.Currency.Inline.${pf1.config.currency.standard}`, { value });
}

function row(label, number, thresholds, format = decimal) {
  const tier = tierOf(number, thresholds);
  return {
    label,
    value: format(number),
    tier,
    tierLabel: tier ? game.i18n.localize(`${LANG}.Tier.${tier}`) : "",
    thresholds: ["blue", "green", "orange"].map((key) => ({
      tier: key,
      value: thresholds && thresholds[key] !== null ? format(thresholds[key]) : "—"
    }))
  };
}

function rank(tier) {
  return tier ? TIERS.indexOf(tier) : TIERS.length;
}

function verdict(offense, defense) {
  const offenseRanks = offense.map((entry) => rank(entry.tier)).sort((a, b) => a - b);
  const checks = [
    { key: "PrimaryOffense", met: offenseRanks[0] <= rank("green") },
    { key: "SecondaryOffense", met: offenseRanks[1] <= rank("orange") },
    { key: "Defense", met: defense.length > 0 && defense.every((entry) => rank(entry.tier) <= rank("orange")) }
  ];
  return checks.map(({ key, met }) => ({ label: game.i18n.localize(`${LANG}.Rule.${key}`), met }));
}

function distributionRows(actor) {
  const totals = wealthDistribution(actor);
  const invested = Object.values(totals).reduce((sum, number) => sum + number, 0);
  return WEALTH_GROUPS.map((group) => ({
    label: game.i18n.localize(`${LANG}.Distribution.${group}`),
    value: wealthText(totals[group]),
    share: invested > 0 ? `${Math.round((totals[group] / invested) * 100)}%` : "—"
  }));
}

function slotLabels(actor) {
  return emptySlots(actor).map((slot) => game.i18n.localize(pf1.config.equipmentSlots.wondrous[slot] ?? slot));
}

function summaryContext({ actor }) {
  const level = characterLevel(actor);
  const marks = benchmarks(level);
  const attacks = attackActions(actor);
  const defense = [
    row(game.i18n.localize(`${LANG}.ArmorClass`), armorClass(actor), marks.ac),
    ...savingThrows(actor).map((save) => row(save.label, save.total, marks.save, signed))
  ];
  const attackRows = attacks.map((attack) => row(attack.label, Math.max(...attack.bonuses), marks.attack, signed));
  const damageRows = attacks.filter((attack) => attack.damage > 0).map((attack) => row(attack.label, expectedDamage(attack, marks.monster.ac), marks.damage));
  const spellRows = spellbookDCs(actor).map((book) => ({ ...row(book.label, book.dc, marks.spellDC), detail: book.spell }));
  const skillRows = rankedSkills(actor).map((skill) => row(skill.label, skill.mod, marks.skill, signed));
  const target = level === 1 ? startingWealth(actor) : WEALTH_BY_LEVEL[benchmarkLevel(level) - 1];
  const wealth = currentWealth(actor);
  const wealthRow = row(game.i18n.localize(`${LANG}.Wealth`), wealth, wealthThresholds(target), wealthText);
  wealthRow.target = target ? wealthText(target) : "—";
  wealthRow.share = target ? `${Math.round((wealth / target) * 100)}%` : "—";
  const sections = [
    { label: `${LANG}.Section.Defense`, rows: defense },
    { label: `${LANG}.Section.Attack`, rows: attackRows },
    { label: `${LANG}.Section.Damage`, rows: damageRows },
    { label: `${LANG}.Section.SpellDC`, rows: spellRows },
    { label: `${LANG}.Section.Skills`, rows: skillRows }
  ].filter((section) => section.rows.length);
  return {
    level,
    monster: marks.monster,
    rules: verdict([...attackRows, ...damageRows, ...spellRows], defense),
    sections,
    wealth: wealthRow,
    distribution: distributionRows(actor),
    emptySlots: slotLabels(actor)
  };
}

export function registerSummary() {
  Hooks.once(ACTOR_TAB_HOOK, ({ register }) => register({
    id: TAB_ID,
    label: `${LANG}.Label`,
    icon: "fa-solid fa-chart-simple",
    template: TEMPLATE,
    context: summaryContext
  }));
}
