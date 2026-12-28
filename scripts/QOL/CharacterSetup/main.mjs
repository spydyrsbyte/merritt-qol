import { MODULE_ID } from "../settings.mjs";
import { ACTOR_TAB_HOOK } from "../ActorOptions/registry.mjs";

const TAB_ID = "character-setup";
const TEMPLATE = `modules/${MODULE_ID}/templates/character-setup.hbs`;
const LANG = "MERRITT_QOL.CharacterSetup";

function abilityChoices() {
  return Object.entries(pf1.config.abilities).map(([key, label]) => ({ key, label: game.i18n.localize(label) }));
}

function link(actor, path, label) {
  return { path, label: game.i18n.localize(label), value: foundry.utils.getProperty(actor, path) ?? "" };
}

function hpLabel(actor) {
  const vigor = game.settings.get("pf1", "healthConfig").getActorConfig(actor)?.rules?.useWoundsAndVigor;
  return vigor ? "PF1.Health.Vigor" : "PF1.Health.HitPoints.Label";
}

function linkGroups(actor) {
  const saves = Object.keys(actor.system.attributes?.savingThrows ?? {}).map((id) => link(actor, `system.attributes.savingThrows.${id}.ability`, pf1.config.savingThrows[id]?.label ?? id));
  const cmd = game.i18n.localize("PF1.CMD.Abbr");
  return [
    { label: "PF1.General", links: [link(actor, "system.attributes.hpAbility", hpLabel(actor))] },
    { label: "PF1.SavingThrow.many", links: saves },
    { label: "PF1.Combat", links: [
      link(actor, "system.attributes.init.ability", "PF1.Initiative.Label"),
      link(actor, "system.attributes.cmbAbility", "PF1.CMB.Label"),
      link(actor, "system.attributes.attack.meleeAbility", "PF1.Melee"),
      link(actor, "system.attributes.attack.rangedAbility", "PF1.Ranged")
    ] },
    { label: "PF1.Defense", links: [
      link(actor, "system.attributes.ac.normal.ability", "PF1.AC.Label"),
      link(actor, "system.attributes.ac.touch.ability", "PF1.AC.Touch.Label"),
      { ...link(actor, "system.attributes.cmd.strAbility", ""), label: `${cmd} (${game.i18n.localize("PF1.AbilityScores.str.Label")})` },
      { ...link(actor, "system.attributes.cmd.dexAbility", ""), label: `${cmd} (${game.i18n.localize("PF1.AbilityScores.dex.Label")})` }
    ] }
  ];
}

function profileEntries(actor) {
  const spells = actor.itemTypes.spell ?? [];
  return [...(actor.itemTypes.spellcasting ?? [])].sort((a, b) => a.sort - b.sort).map((profile) => ({
    itemId: profile.id,
    profileId: profile.system.identifier,
    label: profile.name,
    cl: profile.system.cl?.total ?? 0,
    spells: spells.filter((spell) => spell.system.profile === profile.system.identifier).length
  }));
}

function setupContext({ actor, editable }) {
  return {
    editable,
    noManeuvers: !!actor.system.config?.noManeuvers,
    abilities: abilityChoices(),
    groups: linkGroups(actor),
    profiles: profileEntries(actor)
  };
}

function pf1Action(AppClass, name, actor, event, target) {
  const action = AppClass.DEFAULT_OPTIONS.actions?.[name];
  const handler = action?.handler ?? action;
  if (typeof handler !== "function") return;
  return handler.call(new AppClass({ document: actor }), event, target);
}

function openPointBuy(actor) {
  const AppClass = pf1.applications.PointBuyCalculator;
  const app = Object.values(actor.apps).find((open) => open instanceof AppClass) ?? new AppClass({ document: actor });
  app.render(true);
}

const SETUP_ACTIONS = {
  createProfile: (actor, event, target) => pf1Action(pf1.applications.SpellcastingManager, "createProfile", actor, event, target),
  editProfile: (actor, event, target) => pf1Action(pf1.applications.SpellcastingManager, "editProfile", actor, event, target),
  renameProfile: (actor, event, target) => pf1Action(pf1.applications.SpellcastingManager, "renameProfile", actor, event, target),
  deleteProfile: (actor, event, target) => pf1Action(pf1.applications.SpellcastingManager, "deleteProfile", actor, event, target),
  pointBuy: (actor) => openPointBuy(actor),
  initSkills: (actor, event, target) => pf1Action(pf1.applications.CharacterSettingsPF, "initSkills", actor, event, target)
};

function activateProfileDrag(element, actor) {
  for (const row of element.querySelectorAll(".spellcasting-profile-list > .profile")) {
    row.addEventListener("dragstart", (event) => {
      event.stopPropagation();
      event.dataTransfer.setData("text/plain", row.dataset.itemId);
      event.dataTransfer.effectAllowed = "move";
    });
    row.addEventListener("dragover", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    row.addEventListener("drop", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const item = actor.items.get(event.dataTransfer.getData("text/plain"));
      if (!item || item.type !== "spellcasting" || item.id === row.dataset.itemId) return;
      const manager = new pf1.applications.SpellcastingManager({ document: actor });
      manager._onSort(event, item);
    });
  }
}

function activateSetup(element, { actor, editable }) {
  if (!editable) return;
  for (const input of element.querySelectorAll("[data-path]")) {
    input.addEventListener("change", (event) => {
      event.stopPropagation();
      const value = input.type === "checkbox" ? input.checked : input.value;
      actor.update({ [input.dataset.path]: value });
    });
  }
  for (const control of element.querySelectorAll("[data-setup-action]")) {
    control.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      SETUP_ACTIONS[control.dataset.setupAction]?.(actor, event, control);
    });
  }
  activateProfileDrag(element, actor);
}

export function registerCharacterSetup() {
  Hooks.once(ACTOR_TAB_HOOK, ({ register }) => register({
    id: TAB_ID,
    label: `${LANG}.Label`,
    icon: "fa-solid fa-gears",
    template: TEMPLATE,
    context: setupContext,
    onRender: activateSetup
  }));
}
