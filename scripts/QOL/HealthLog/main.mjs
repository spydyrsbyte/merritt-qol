import {
  HEALTH_LOG_ACTORS, HEALTH_LOG_AUDIENCE, HEALTH_LOG_BOLD, HEALTH_LOG_DAMAGE_COLOR, HEALTH_LOG_DETAIL, HEALTH_LOG_FONT,
  HEALTH_LOG_FONT_SIZE, HEALTH_LOG_HEALING_COLOR, HEALTH_LOG_ITALIC, HEALTH_LOG_TEXT_COLOR, MODULE_ID, registerSettings, setting
} from "../settings.mjs";
import { registerLoggingMenu } from "../Logging/config.mjs";

const BEFORE_KEY = "merrittQolHealthBefore";
const HARM_FLAG = "healthLog";
const MESSAGE_CLASS = "merritt-qol-health-log-message";
const POOLS = ["hp", "temp", "nonlethal"];
const HIT_POINT_POOLS = ["temp", "hp"];
const HARM_SIGN = { hp: -1, temp: -1, nonlethal: 1 };
const ACTOR_TYPES = { characters: "character", npcs: "npc" };

export function registerHealthLog() {
  registerSettings();
  registerLoggingMenu();
  Hooks.on("preUpdateActor", (actor, changes, options) => recordBefore(actor, options));
  Hooks.on("preUpdateActorDelta", (delta, changes, options) => recordBefore(delta.syntheticActor, options));
  Hooks.on("updateActor", onUpdateActor);
  Hooks.on("renderChatMessageHTML", onRenderChatMessage);
}

function healthOf(actor) {
  const hp = actor?.system?.attributes?.hp;
  if (!hp) return null;
  return { hp: Number(hp.value) || 0, temp: Number(hp.temp) || 0, nonlethal: Number(hp.nonlethal) || 0 };
}

function logsActor(actor) {
  const chosen = setting(HEALTH_LOG_ACTORS);
  return chosen === "all" || actor.type === ACTOR_TYPES[chosen];
}

function recordBefore(actor, options) {
  if (!actor || setting(HEALTH_LOG_DETAIL) === "off" || !logsActor(actor)) return;
  const health = healthOf(actor);
  if (!health) return;
  options[BEFORE_KEY] ??= {};
  options[BEFORE_KEY][actor.uuid] = health;
}

function onUpdateActor(actor, changes, options, userId) {
  if (userId !== game.user.id) return;
  const before = options[BEFORE_KEY]?.[actor.uuid];
  const after = healthOf(actor);
  if (!before || !after) return;
  const harm = Object.fromEntries(POOLS.map((pool) => [pool, HARM_SIGN[pool] * (after[pool] - before[pool])]));
  if (POOLS.every((pool) => !harm[pool])) return;
  return postHealthLog(actor, harm);
}

function totalHarm(harm) {
  return POOLS.reduce((sum, pool) => sum + (Number(harm?.[pool]) || 0), 0);
}

function poolBreakdown(harm) {
  const changed = HIT_POINT_POOLS.filter((pool) => harm[pool]);
  const mixed = new Set(changed.map((pool) => Math.sign(harm[pool]))).size > 1;
  return changed.map((pool) => {
    const amount = mixed ? (harm[pool] > 0 ? `\u2212${harm[pool]}` : `+${-harm[pool]}`) : String(Math.abs(harm[pool]));
    return `${game.i18n.localize(`MERRITT_QOL.HealthLog.Pools.${pool}`)} ${amount}`;
  }).join(", ");
}

function hitPointClause(harm, detailed) {
  const amount = harm.hp + harm.temp;
  if (!amount && !(detailed && (harm.hp || harm.temp))) return null;
  const verb = amount > 0 ? "Loses" : "Gains";
  const count = Math.abs(amount);
  const clause = game.i18n.format(`MERRITT_QOL.HealthLog.Text.${verb}${count === 1 ? "One" : ""}`, { amount: count });
  return detailed ? `${clause} (${poolBreakdown(harm)})` : clause;
}

function nonlethalClause(harm) {
  if (!harm.nonlethal) return null;
  const key = harm.nonlethal > 0 ? "TakesNonlethal" : "HealsNonlethal";
  return game.i18n.format(`MERRITT_QOL.HealthLog.Text.${key}`, { amount: Math.abs(harm.nonlethal) });
}

function messageContent(actor, harm) {
  const detailed = setting(HEALTH_LOG_DETAIL) === "detailed";
  const found = [hitPointClause(harm, detailed), nonlethalClause(harm)].filter(Boolean);
  const clauses = found.length ? found : [hitPointClause(harm, true)];
  const name = foundry.utils.escapeHTML(actor.token?.name ?? actor.name);
  const text = foundry.utils.escapeHTML(clauses.join(game.i18n.localize("MERRITT_QOL.HealthLog.Text.And")));
  return `<div class="merritt-qol-health-log">${name} ${text}</div>`;
}

function knownToPlayers(actor) {
  return game.users.some((user) => !user.isGM && actor.testUserPermission(user, "LIMITED"));
}

function recipients(actor) {
  const audience = setting(HEALTH_LOG_AUDIENCE);
  if (audience === "everyone" || (audience === "hiddenNpcs" && knownToPlayers(actor))) return [];
  return game.users
    .filter((user) => user.isGM || (audience === "owners" && actor.testUserPermission(user, "OWNER")))
    .map((user) => user.id);
}

function postHealthLog(actor, harm) {
  return ChatMessage.implementation.create({
    content: messageContent(actor, harm),
    speaker: ChatMessage.implementation.getSpeaker({ actor, token: actor.token }),
    whisper: recipients(actor),
    flags: { [MODULE_ID]: { [HARM_FLAG]: harm } }
  });
}

function onRenderChatMessage(message, html) {
  const harm = message.getFlag(MODULE_ID, HARM_FLAG);
  if (!harm) return;
  const font = setting(HEALTH_LOG_FONT);
  const size = setting(HEALTH_LOG_FONT_SIZE);
  html.classList.add(MESSAGE_CLASS);
  html.style.setProperty("--merritt-qol-health-background", totalHarm(harm) > 0 ? setting(HEALTH_LOG_DAMAGE_COLOR) : setting(HEALTH_LOG_HEALING_COLOR));
  html.style.setProperty("--merritt-qol-health-text", setting(HEALTH_LOG_TEXT_COLOR));
  html.style.setProperty("--merritt-qol-health-weight", setting(HEALTH_LOG_BOLD) ? "bold" : "normal");
  html.style.setProperty("--merritt-qol-health-style", setting(HEALTH_LOG_ITALIC) ? "italic" : "normal");
  if (font) html.style.setProperty("--merritt-qol-health-font", `"${font.replace(/["\\]/g, "")}"`);
  if (size) html.style.setProperty("--merritt-qol-health-size", `${size}px`);
}
