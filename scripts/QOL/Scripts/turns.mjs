import { MODULE_ID } from "../settings.mjs";
import { TURN_CATEGORIES, TURN_VARIABLES } from "./categories.mjs";
import { runScriptsInOrder } from "./runner.mjs";

const BEGUN_FLAG = "combatBegun";
const LAST_ROUND_FLAG = "lastTurnRound";

function runTurnScripts(key, hook, combat, combatant, round) {
  return runScriptsInOrder({
    category: TURN_CATEGORIES[key],
    variables: TURN_VARIABLES,
    actor: combatant?.actor,
    values: { combat, combatant, round },
    hook,
    args: [combat]
  });
}

async function runForEachActor(key, hook, combat, round) {
  const actors = new Set();
  for (const combatant of combat.combatants) {
    if (!combatant.actor || actors.has(combatant.actor)) continue;
    actors.add(combatant.actor);
    await runTurnScripts(key, hook, combat, combatant, round);
  }
}

async function runOncePerRound(key, combat, combatant, round) {
  if (!combatant) return;
  const path = `${LAST_ROUND_FLAG}.${key}`;
  if (round <= (combatant.getFlag(MODULE_ID, path) ?? 0)) return;
  await combatant.setFlag(MODULE_ID, path, round);
  await runTurnScripts(key, "combatTurnChange", combat, combatant, round);
}

async function onTurnChange(combat, previous, current) {
  if (!game.user.isActiveGM) return;
  if (!previous.round && current.round > 0) {
    if (!combat.getFlag(MODULE_ID, BEGUN_FLAG)) {
      await combat.setFlag(MODULE_ID, BEGUN_FLAG, true);
      await runForEachActor("CombatStart", "combatTurnChange", combat, current.round);
    }
  }
  else {
    const forward = current.round > previous.round || (current.round === previous.round && current.turn > previous.turn);
    if (!forward) return;
    await runOncePerRound("TurnEnd", combat, combat.combatants.get(previous.combatantId), previous.round);
  }
  await runOncePerRound("TurnStart", combat, combat.combatants.get(current.combatantId), current.round);
}

async function onDeleteCombat(combat) {
  if (!game.user.isActiveGM || !combat.getFlag(MODULE_ID, BEGUN_FLAG)) return;
  await runForEachActor("CombatEnd", "deleteCombat", combat, combat.round);
}

export function registerTurnScripts() {
  Hooks.on("combatTurnChange", onTurnChange);
  Hooks.on("deleteCombat", onDeleteCombat);
}
