import { MODULE_ID } from "../settings.mjs";

export const PASSIVE_ITEM_TYPES = ["feat", "buff", "equipment", "weapon", "loot", "implant", "class"];
export const USED_ITEM_TYPES = ["attack", "spell", "consumable"];
export const SCRIPT_VARIABLES = ["item", "actor", "token", "usedItem", "hook", "args"];
export const CUSTOM_CATEGORY = `${MODULE_ID}-custom`;
export const TURN_VARIABLES = ["combat", "combatant", "round"];
export const TURN_CATEGORIES = {
  CombatStart: `${MODULE_ID}-combat-start`,
  TurnStart: `${MODULE_ID}-turn-start`,
  TurnEnd: `${MODULE_ID}-turn-end`,
  CombatEnd: `${MODULE_ID}-combat-end`
};

function actorFrom(subject, speaker) {
  if (subject instanceof Actor) return subject;
  if (subject?.actor instanceof Actor) return subject.actor;
  return speaker ? ChatMessage.getSpeakerActor(speaker) : null;
}

export const ROLL_CATEGORIES = [
  {
    id: `${MODULE_ID}-attack`,
    key: "Attack",
    hook: "pf1.action.attack.configure",
    usedItems: true,
    variables: ["actionUse", "attackConfig", "rollOptions", "rollData", "parts", "changes", "options"],
    read: (actionUse, attackConfig, rollOptions, data) => ({
      actor: actionUse.actor,
      usedItem: actionUse.item,
      values: { actionUse, attackConfig, rollOptions, rollData: data.rollData, parts: data.parts, changes: data.changes, options: data.options }
    })
  },
  {
    id: `${MODULE_ID}-damage`,
    key: "Damage",
    hook: "pf1.action.damage.configure",
    usedItems: true,
    variables: ["actionUse", "options", "rollData", "parts", "changes"],
    read: (actionUse, options, data) => ({
      actor: actionUse.actor,
      usedItem: actionUse.item,
      values: { actionUse, options, rollData: data.rollData, parts: data.parts, changes: data.changes }
    })
  },
  {
    id: `${MODULE_ID}-action`,
    key: "Action",
    hook: "pf1.action.configure",
    usedItems: true,
    variables: ["actionUse"],
    read: (actionUse) => ({ actor: actionUse.actor, usedItem: actionUse.item, values: { actionUse } })
  },
  {
    id: `${MODULE_ID}-d20`,
    key: "D20",
    hook: "pf1.roll.d20.configure",
    cancelable: true,
    variables: ["roll", "options"],
    read: (roll, options) => ({ actor: actorFrom(null, options?.speaker), usedItem: null, values: { roll, options } })
  },
  {
    id: `${MODULE_ID}-skill`,
    key: "Skill",
    hook: "pf1.roll.skill.configure",
    cancelable: true,
    variables: ["skillId", "rollOptions"],
    read: (subject, skillId, rollOptions) => ({ actor: actorFrom(subject, rollOptions?.speaker), usedItem: null, values: { skillId, rollOptions } })
  },
  {
    id: `${MODULE_ID}-save`,
    key: "Save",
    hook: "pf1.roll.save.configure",
    cancelable: true,
    variables: ["saveId", "rollOptions"],
    read: (subject, saveId, rollOptions) => ({ actor: actorFrom(subject, rollOptions?.speaker), usedItem: null, values: { saveId, rollOptions } })
  }
];

export function registerScriptCategories() {
  const registry = pf1.registry.scriptCalls;
  for (const category of ROLL_CATEGORIES) {
    registry.register(MODULE_ID, category.id, {
      name: `MERRITT_QOL.Scripts.Categories.${category.key}.Name`,
      info: `MERRITT_QOL.Scripts.Categories.${category.key}.Info`,
      itemTypes: category.usedItems ? [...PASSIVE_ITEM_TYPES, ...USED_ITEM_TYPES] : PASSIVE_ITEM_TYPES
    });
  }
  for (const [key, id] of Object.entries(TURN_CATEGORIES)) {
    registry.register(MODULE_ID, id, {
      name: `MERRITT_QOL.Scripts.Categories.${key}.Name`,
      info: `MERRITT_QOL.Scripts.Categories.${key}.Info`,
      itemTypes: PASSIVE_ITEM_TYPES
    });
  }
  registry.register(MODULE_ID, CUSTOM_CATEGORY, {
    name: "MERRITT_QOL.Scripts.Categories.Custom.Name",
    info: "MERRITT_QOL.Scripts.Categories.Custom.Info",
    itemTypes: PASSIVE_ITEM_TYPES
  });
}
