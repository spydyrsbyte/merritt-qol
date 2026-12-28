import { MODULE_ID } from "../settings.mjs";
import { PASSIVE_ITEM_TYPES, SCRIPT_VARIABLES } from "./categories.mjs";

const AsyncFunction = (async () => {}).constructor;
const compiled = new Map();

function compile(source, names) {
  const key = `${names.join(",")}\n${source}`;
  if (!compiled.has(key)) {
    let fn;
    try {
      fn = new Function(...names, source);
    }
    catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      fn = new AsyncFunction(...names, source);
    }
    compiled.set(key, fn);
  }
  return compiled.get(key);
}

function scriptSource(script) {
  return script.isMacro ? fromUuidSync(script.value)?.command ?? "" : script.value ?? "";
}

function report(item, script, error) {
  console.error(`${MODULE_ID} | Script "${script.name}" on "${item.name}" [${item.uuid}] failed.`, error);
  ui.notifications.error("MERRITT_QOL.Scripts.Failed", { format: { script: script.name, item: item.name } });
}

function actorToken(actor) {
  return actor.token?.object ?? actor.getActiveTokens()[0] ?? null;
}

function scriptItems(actor, usedItem) {
  const items = actor.items.filter((item) => PASSIVE_ITEM_TYPES.includes(item.type) && item.isActive);
  if (usedItem && !items.includes(usedItem)) items.push(usedItem);
  return items;
}

function matchingScripts({ category, actor, usedItem = null, accepts = () => true }) {
  return scriptItems(actor, usedItem)
    .flatMap((item) => (item.scriptCalls?.filter((script) => script.category === category && accepts(item, script)) ?? []).map((script) => ({ item, script })))
    .sort((a, b) => b.script.priority - a.script.priority);
}

function execute(item, script, { variables = [], actor, usedItem = null, values = {}, hook, args }) {
  const fn = compile(scriptSource(script), [...SCRIPT_VARIABLES, ...variables]);
  return fn(item, actor, actorToken(actor), usedItem, hook, args, ...variables.map((name) => values[name]));
}

export function runScripts(run) {
  if (!run.actor) return true;
  let allowed = true;
  for (const { item, script } of matchingScripts(run)) {
    try {
      const result = execute(item, script, run);
      if (result instanceof Promise) result.catch((error) => report(item, script, error));
      else if (result === false) allowed = false;
    }
    catch (error) {
      report(item, script, error);
    }
  }
  return allowed;
}

export async function runScriptsInOrder(run) {
  if (!run.actor) return;
  for (const { item, script } of matchingScripts(run)) {
    try {
      await execute(item, script, run);
    }
    catch (error) {
      report(item, script, error);
    }
  }
}
