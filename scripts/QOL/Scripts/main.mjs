import { ROLL_CATEGORIES, registerScriptCategories } from "./categories.mjs";
import { registerCustomHooks } from "./custom.mjs";
import { registerScriptEditor } from "./editor.mjs";
import { runScripts } from "./runner.mjs";
import { registerTurnScripts } from "./turns.mjs";

function registerRollHooks() {
  for (const category of ROLL_CATEGORIES) {
    Hooks.on(category.hook, (...args) => {
      const { actor, usedItem, values } = category.read(...args);
      const allowed = runScripts({ category: category.id, variables: category.variables, actor, usedItem, values, hook: category.hook, args });
      if (category.cancelable && !allowed) return false;
    });
  }
}

export function registerScripts() {
  registerScriptCategories();
  registerRollHooks();
  registerCustomHooks();
  registerTurnScripts();
  registerScriptEditor();
}
