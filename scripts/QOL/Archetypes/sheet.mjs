import { MODULE_ID } from "../settings.mjs";
import { CASTING_MODES, REMOVABLE_LISTS, SAVES, classByTag, classFeatureLinks, sameFeature, sourceUuid, uniformUuid } from "./data.mjs";
import { picksOf } from "../Picks/data.mjs";
import { archetypeTab, archetypeTabs } from "./registry.mjs";

const PF1_ITEMS = "systems/pf1/templates/items";
const TEMPLATES = `modules/${MODULE_ID}/templates/archetype`;
const SIDES = ["lost", "gained"];
const LIST_LABELS = { classSkills: "PF1.ClassSkills", weaponProf: "PF1.Proficiency.Weapon.many", armorProf: "PF1.Proficiency.Armor.many" };
const LIST_OPTIONS = { classSkills: "classSkills", weaponProf: "weaponProficiencies", armorProf: "armorProficiencies" };

function documentName(uuid) {
  if (!uuid) return "";
  return fromUuidSync(uuid, { strict: false })?.name ?? "";
}

function featureKey(feature) {
  return `${feature.uuid}|${feature.level ?? ""}|${feature.pick ?? ""}`;
}

function pickChoices(feature) {
  return picksOf(feature).map((row) => ({
    uuid: uniformUuid(feature.uuid),
    level: row.level || null,
    pick: row.id,
    name: game.i18n.format(`MERRITT_QOL.Picks.${row.level ? "OfFeatureLevel" : "OfFeature"}`, { feature: feature.name, name: row.name || game.i18n.localize("MERRITT_QOL.Picks.Pick"), level: row.level })
  }));
}

async function replaceableFeatures(cls) {
  const links = classFeatureLinks(cls).map((link) => ({ ...link, name: link.name || documentName(link.uuid) || link.uuid }));
  const sources = await Promise.all([...new Set(links.map((link) => link.uuid))].map((uuid) => fromUuid(uuid)));
  const picks = new Map(sources.filter(Boolean).map((source) => [uniformUuid(source.uuid), pickChoices(source)]));
  return links.flatMap((link) => {
    const choices = picks.get(link.uuid) ?? [];
    picks.delete(link.uuid);
    return [link, ...choices];
  });
}

function skillName(id, actor) {
  return actor?.getSkillInfo(id)?.fullName || pf1.utils.packs.skills[id]?.fullName || id;
}

function listEntries(key, ids, actor) {
  const labels = key === "classSkills" ? null : pf1.config[LIST_OPTIONS[key]];
  const entries = [...(ids ?? [])].map((id) => ({ id, label: labels ? labels[id] ?? id : skillName(id, actor) }));
  return entries.sort((a, b) => pf1.utils.i18n.sortCollator.compare(a.label, b.label));
}

export function createArchetypeSheet() {
  const { ItemSheetPF } = pf1.applications.item.abstract;
  const { links: linksPart, details: detailsPart, advanced: advancedPart, changes: changesPart, ...commonParts } = ItemSheetPF.PARTS;
  const extraTabs = archetypeTabs();

  return class ArchetypeSheet extends ItemSheetPF {
    static DEFAULT_OPTIONS = {
      classes: ["merritt-qol-archetype"],
      window: { icon: "fa-solid fa-shuffle" },
      actions: {
        addFeature: ArchetypeSheet.onAddFeature,
        deleteFeature: ArchetypeSheet.onDeleteFeature,
        clearFeature: ArchetypeSheet.onClearFeature,
        clearClass: ArchetypeSheet.onClearClass
      }
    };

    static PARTS = {
      ...commonParts,
      main: { ...commonParts.main, template: `${TEMPLATES}/sheet.hbs` },
      header: {
        template: `${TEMPLATES}/header.hbs`,
        templates: [
          "systems/pf1/templates/internal/header-notifications.hbs",
          "systems/pf1/templates/internal/content-source-view.hbs",
          `${PF1_ITEMS}/parts/item-summary.hbs`
        ]
      },
      sidebar: { ...commonParts.sidebar, template: `${TEMPLATES}/sidebar.hbs` },
      description: {
        ...commonParts.description,
        template: `${PF1_ITEMS}/tabs/immaterial-description.hbs`,
        templates: [`${PF1_ITEMS}/parts/item-instructions.hbs`]
      },
      features: { template: `${TEMPLATES}/features.hbs`, scrollable: [""] },
      details: {
        template: `${TEMPLATES}/details.hbs`,
        templates: [`${PF1_ITEMS}/parts/item-tags.hbs`, `${PF1_ITEMS}/parts/item-tag.hbs`],
        scrollable: [""]
      },
      changes: changesPart,
      ...Object.fromEntries(extraTabs.map((tab) => [tab.id, { template: `${TEMPLATES}/extra-tab.hbs`, scrollable: [""] }])),
      advanced: advancedPart
    };

    static TABS = {
      primary: {
        tabs: [
          { id: "description", label: "PF1.Description" },
          { id: "features", label: "MERRITT_QOL.Archetypes.Features.Label" },
          { id: "details", label: "PF1.Details" },
          { id: "changes", label: "PF1.Changes.many" },
          ...extraTabs.map((tab) => ({ id: tab.id, label: tab.label })),
          { id: "advanced", label: "PF1.Advanced" }
        ]
      }
    };

    async #sourceClass() {
      const { class: tag, classSource } = this.item.system;
      const owned = classByTag(this.actor, tag);
      if (owned) return owned;
      const source = classSource.uuid ? await fromUuid(classSource.uuid) : null;
      return source?.type === "class" ? source : null;
    }

    async _prepareContext(options) {
      const context = await super._prepareContext(options);
      const cls = await this.#sourceClass();
      const { classSource } = this.item.system;
      return Object.assign(context, {
        sheetTabs: context.tabs.primary,
        archetypeClass: {
          name: cls?.name || classSource.name || this.item.system.class,
          uuid: cls?.uuid ?? "",
          tag: this.item.system.class
        },
        classFeatures: await replaceableFeatures(cls)
      });
    }

    async _preparePartContext(partId, context, options) {
      context = await super._preparePartContext(partId, context, options);
      if (partId === "features") context.featureRows = this.#featureRows(context);
      if (partId === "details") Object.assign(context, this.#statisticsContext());
      const tab = archetypeTab(partId);
      if (tab) {
        const data = await tab.context?.({ item: this.item, sheet: this, editable: context.editable }) ?? {};
        context.extraTab = {
          id: tab.id,
          cssClass: context.tabs.primary[tab.id]?.cssClass ?? "",
          html: await foundry.applications.handlebars.renderTemplate(tab.template, data)
        };
      }
      return context;
    }

    #featureRows(context) {
      const collator = pf1.utils.i18n.sortCollator;
      return this.item.system.features.map((row) => {
        const listed = context.classFeatures.find((feature) => (feature.pick ?? "") === row.lost.pick && sameFeature(feature, { ...row.lost, uuid: uniformUuid(row.lost.uuid) }));
        const selected = row.lost.uuid ? featureKey(listed ?? row.lost) : "";
        const choices = context.classFeatures.map((feature) => ({
          key: featureKey(feature),
          label: feature.level && !feature.pick ? game.i18n.format("MERRITT_QOL.Archetypes.Features.AtLevel", { name: feature.name, level: feature.level }) : feature.name
        }));
        if (row.lost.uuid && !listed) choices.push({ key: selected, label: (!row.lost.pick && documentName(row.lost.uuid)) || row.lost.name || row.lost.uuid });
        return {
          id: row.id,
          level: row.level,
          lost: { uuid: row.lost.uuid, selected, unlisted: !!row.lost.uuid && context.classFeatures.length > 0 && !listed },
          gained: { uuid: row.gained.uuid, name: documentName(row.gained.uuid) || row.gained.name },
          choices
        };
      }).sort((a, b) => a.level - b.level || collator.compare(a.gained.name, b.gained.name));
    }

    #statisticsContext() {
      const { statistics } = this.item.system;
      const { spellcasting } = pf1.config;
      const labelled = (entries) => Object.fromEntries(Object.entries(entries).map(([key, entry]) => [key, game.i18n.localize(entry.label)]));
      return {
        statistics,
        hitDice: Object.fromEntries(pf1.config.hitDieSizes.map((size) => [size, game.i18n.format("PF1.DieSize", { size })])),
        saves: SAVES.map((save) => ({ id: save, label: pf1.config.savingThrows[save].label, ...statistics.savingThrows[save] })),
        castingModes: Object.fromEntries(CASTING_MODES.map((mode) => [mode, `MERRITT_QOL.Archetypes.Casting.${mode}`])),
        replacesCasting: statistics.casting.mode === "replace",
        castingChoices: { types: labelled(spellcasting.type), scale: labelled(spellcasting.scale), spells: labelled(spellcasting.kind) },
        lists: REMOVABLE_LISTS.map((key) => {
          const added = this.item.system._source[key];
          return {
            key,
            label: LIST_LABELS[key],
            options: LIST_OPTIONS[key],
            added: listEntries(key, added, this.actor),
            removed: listEntries(key, statistics.removed[key], this.actor)
          };
        })
      };
    }

    async _onRender(context, options) {
      await super._onRender(context, options);
      for (const tab of archetypeTabs()) {
        const element = this.element.querySelector(`.tab[data-group="primary"][data-tab="${tab.id}"]`);
        if (element) tab.onRender?.(element, { item: this.item, sheet: this, editable: this.isSafeEditable });
      }
    }

    async _onChange(event, target) {
      const field = target.dataset.featureField;
      if (!field) return super._onChange(event, target);
      const id = target.closest("[data-feature-id]").dataset.featureId;
      if (field === "level") await this.#updateFeature(id, (row) => row.level = Math.max(1, Math.floor(Number(target.value)) || 1));
      else await this.#chooseLost(id, target.value);
      return true;
    }

    async #chooseLost(id, key) {
      const features = await replaceableFeatures(await this.#sourceClass());
      const feature = features.find((entry) => featureKey(entry) === key);
      if (!feature && key) return;
      await this.#updateFeature(id, (row) => this.#setLost(row, feature ?? null));
    }

    #setLost(row, feature) {
      row.lost = feature ? { uuid: feature.uuid, name: feature.name, level: feature.level ?? null, pick: feature.pick ?? "" } : { uuid: "", name: "", level: null, pick: "" };
      if (feature?.level) row.level = feature.level;
    }

    #updateFeature(id, change) {
      const features = foundry.utils.deepClone(this.item.system._source.features);
      const row = features.find((entry) => entry.id === id);
      if (!row) return null;
      change(row);
      return this.item.update({ "system.features": features });
    }

    async #setClass(cls) {
      if (this.actor) return ui.notifications.warn("MERRITT_QOL.Archetypes.ClassLocked", { localize: true });
      return this.item.update({ "system.class": cls.system.tag, "system.classSource": { uuid: cls.actor ? sourceUuid(cls) : cls.uuid, name: cls.name } });
    }

    async _onDropItem(event, dropped, dropData) {
      const tab = event.target.closest(".tab[data-tab]")?.dataset.tab;
      if (dropped?.type === "class") return this.#setClass(dropped);
      if (tab !== "features" || !dropped) return super._onDropItem(event, dropped, dropData);
      const uuid = dropped.actor ? sourceUuid(dropped) : uniformUuid(dropped.uuid);
      if (!uuid) return ui.notifications.warn("MERRITT_QOL.Archetypes.NoSource", { format: { item: dropped.name } });
      const side = event.target.closest("[data-feature-side]")?.dataset.featureSide ?? "gained";
      const id = event.target.closest("[data-feature-id]")?.dataset.featureId;
      const listed = side === "lost" ? classFeatureLinks(await this.#sourceClass()).find((link) => link.uuid === uuid) : null;
      const place = (row) => {
        if (side === "lost") this.#setLost(row, { uuid, name: dropped.name, level: listed?.level ?? null });
        else row.gained = { uuid, name: dropped.name };
      };
      if (id) return this.#updateFeature(id, place);
      const row = { id: foundry.utils.randomID(), level: 1, lost: { uuid: "", name: "", level: null, pick: "" }, gained: { uuid: "", name: "" } };
      place(row);
      return this.item.update({ "system.features": [...this.item.system._source.features, row] });
    }

    static onAddFeature() {
      if (!this.isSafeEditable) return null;
      return this.item.update({ "system.features": [...this.item.system._source.features, { id: foundry.utils.randomID(), level: 1 }] });
    }

    static onDeleteFeature(event, target) {
      if (!this.isSafeEditable) return null;
      const { featureId } = target.closest("[data-feature-id]").dataset;
      return this.item.update({ "system.features": this.item.system._source.features.filter((row) => row.id !== featureId) });
    }

    static onClearFeature(event, target) {
      const side = target.closest("[data-feature-side]").dataset.featureSide;
      if (!this.isSafeEditable || !SIDES.includes(side)) return null;
      return this.#updateFeature(target.closest("[data-feature-id]").dataset.featureId, (row) => {
        if (side === "lost") this.#setLost(row, null);
        else row.gained = { uuid: "", name: "" };
      });
    }

    static onClearClass() {
      if (!this.isSafeEditable || this.actor) return null;
      return this.item.update({ "system.class": "", "system.classSource": { uuid: "", name: "" } });
    }
  };
}
