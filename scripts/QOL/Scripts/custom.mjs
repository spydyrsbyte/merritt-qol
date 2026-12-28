import { MODULE_ID } from "../settings.mjs";
import { CUSTOM_CATEGORY } from "./categories.mjs";
import { runScripts } from "./runner.mjs";

export const SCRIPT_HOOKS_FLAG = "scriptHooks";
export const RUN_ON_CHOICES = ["user", "gm", "everyone"];
export const DEFAULT_RUN_ON = "user";

const watchedHooks = new Set();

export function scriptHook(item, scriptId) {
  const entry = item.flags?.[MODULE_ID]?.[SCRIPT_HOOKS_FLAG]?.[scriptId];
  return { hook: entry?.hook ?? "", runOn: RUN_ON_CHOICES.includes(entry?.runOn) ? entry.runOn : DEFAULT_RUN_ON };
}

function hookActor(args) {
  for (const arg of args) {
    if (arg instanceof Actor) return arg;
    if (arg instanceof Combat) return arg.combatant?.actor ?? null;
    if (arg instanceof ChatMessage) return ChatMessage.getSpeakerActor(arg.speaker);
    if (arg?.actor instanceof Actor) return arg.actor;
  }
  return null;
}

function runsHere(runOn, args) {
  if (runOn === "everyone") return true;
  if (runOn === "gm") return game.users.activeGM?.isSelf ?? false;
  const userId = args.find((arg) => typeof arg === "string" && game.users.has(arg));
  return userId ? userId === game.user.id : true;
}

function dispatch(hook, args) {
  const allowed = runScripts({
    category: CUSTOM_CATEGORY,
    actor: hookActor(args),
    hook,
    args,
    accepts: (item, script) => {
      const entry = scriptHook(item, script.id);
      return entry.hook === hook && runsHere(entry.runOn, args);
    }
  });
  return allowed ? undefined : false;
}

export function watchItem(item) {
  for (const script of item.scriptCalls ?? []) {
    if (script.category !== CUSTOM_CATEGORY) continue;
    const { hook } = scriptHook(item, script.id);
    if (!hook || watchedHooks.has(hook)) continue;
    watchedHooks.add(hook);
    Hooks.on(hook, (...args) => dispatch(hook, args));
  }
}

function watchWorld() {
  for (const actor of game.actors) actor.items.forEach(watchItem);
  for (const scene of game.scenes) {
    for (const token of scene.tokens) {
      if (!token.actorLink && token.actor) token.actor.items.forEach(watchItem);
    }
  }
}

export function registerCustomHooks() {
  Hooks.once("ready", watchWorld);
  Hooks.on("createItem", watchItem);
  Hooks.on("updateItem", watchItem);
}
