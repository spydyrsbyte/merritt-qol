import { MODULE_ID } from "../settings.mjs";

export const ARCHETYPE_TYPE = `${MODULE_ID}.archetype`;
export const SAVES = ["fort", "ref", "will"];
export const REMOVABLE_LISTS = ["classSkills", "weaponProf", "armorProf"];
export const CASTING_MODES = ["replace", "remove"];
export const CASTING_KEYS = ["type", "progression", "ability", "spells", "domain", "offset", "cantrips"];

export function uniformUuid(uuid) {
  if (!uuid) return "";
  return uuid.startsWith(".") ? uuid : foundry.utils.parseUuid(uuid)?.uuid ?? uuid;
}

export function sourceUuid(item) {
  return uniformUuid(item._stats?.compendiumSource || item._stats?.duplicateSource || item.getFlag("pf1", "source"));
}

export function classByTag(actor, tag) {
  if (!actor || !tag) return null;
  return actor.items.find((item) => item.type === "class" && item.system.tag === tag) ?? null;
}

export function archetypesOf(actor, tag) {
  if (!actor || !tag) return [];
  return actor.items.filter((item) => item.type === ARCHETYPE_TYPE && item.system.class === tag).sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));
}

export function classLevel(cls) {
  return cls.actor?.classes?.[cls.system.tag]?.unlevel ?? cls.system.level ?? 0;
}

export function classFeatureLinks(cls) {
  return (cls?.system.links?.supplements ?? []).filter((link) => link.uuid).map((link) => ({ uuid: uniformUuid(link.uuid), level: link.level || null, name: link.name || "" }));
}

export function sameFeature(a, b) {
  if (a.uuid !== b.uuid) return false;
  if (a.pick || b.pick) return !a.pick || !b.pick || a.pick === b.pick;
  return (!a.level || !b.level || a.level === b.level);
}

export function isReplaced(link, replacedEntries, links) {
  const replaced = replacedEntries.filter((entry) => !entry.pick);
  if (links.filter((other) => other.uuid === link.uuid).length < 2) return replaced.some((entry) => entry.uuid === link.uuid);
  return replaced.some((entry) => sameFeature(entry, link));
}

export function replacedFeaturesOf(rows) {
  return rows.filter((row) => row.lost?.uuid).map((row) => ({ uuid: uniformUuid(row.lost.uuid), name: row.lost.name, level: row.lost.level, pick: row.lost.pick || "" }));
}

export function conflictWith(replaced, others) {
  for (const other of others) {
    for (const feature of replaced) {
      if (other.system.replacedFeatures.some((entry) => sameFeature(entry, feature))) return { other, feature };
    }
  }
  return null;
}

function filled(value) {
  return value !== undefined && value !== null && value !== "";
}

export function createArchetypeData() {
  const { BaseItemModel } = pf1.models.item.abstract;

  return class ArchetypeData extends BaseItemModel {
    static metadata = Object.freeze({
      ...super.metadata,
      type: ARCHETYPE_TYPE,
      label: `TYPES.Item.${ARCHETYPE_TYPE}`,
      supplementLevel: true,
      passive: true
    });

    static defineSchema() {
      const fields = foundry.data.fields;
      const { FormulaField } = pf1.models.fields;
      const text = () => new fields.StringField({ required: true, blank: true, initial: "" });
      const count = (options = {}) => new fields.NumberField({ required: true, nullable: true, integer: true, initial: null, ...options });
      const idSet = () => new fields.SetField(new fields.StringField({ required: true, blank: false }));
      const schema = {
        ...super.defineSchema(),
        class: text(),
        classSource: new fields.SchemaField({ uuid: text(), name: text() }),
        features: new fields.ArrayField(new fields.SchemaField({
          id: new fields.StringField({ required: true, blank: false, initial: () => foundry.utils.randomID() }),
          level: new fields.NumberField({ required: true, nullable: false, integer: true, min: 1, initial: 1 }),
          lost: new fields.SchemaField({ uuid: text(), name: text(), level: count({ min: 1 }), pick: text() }),
          gained: new fields.SchemaField({ uuid: text(), name: text() })
        })),
        statistics: new fields.SchemaField({
          hd: count({ min: 1 }),
          bab: text(),
          babFormula: new FormulaField(),
          skillsPerLevel: count({ min: 0 }),
          spellsPerDay: count(),
          savingThrows: new fields.SchemaField(Object.fromEntries(SAVES.map((save) => [save, new fields.SchemaField({ value: text(), custom: new FormulaField() })]))),
          removed: new fields.SchemaField(Object.fromEntries(REMOVABLE_LISTS.map((key) => [key, idSet()]))),
          casting: new fields.SchemaField({
            mode: new fields.StringField({ required: true, blank: true, initial: "", choices: ["", ...CASTING_MODES] }),
            type: text(),
            progression: text(),
            ability: text(),
            spells: text(),
            domain: count({ min: 0 }),
            offset: count(),
            cantrips: new fields.BooleanField({ initial: true })
          })
        })
      };
      delete schema.subType;
      return schema;
    }

    prepareBaseData() {
      super.prepareBaseData();
      this.links.supplements = this.gainedFeatures;
    }

    get gainedFeatures() {
      return this.features.filter((row) => row.gained.uuid).map((row) => ({ uuid: row.gained.uuid, name: row.gained.name, level: row.level }));
    }

    get replacedFeatures() {
      return replacedFeaturesOf(this.features);
    }

    get statisticOverrides() {
      const { hd, bab, babFormula, skillsPerLevel, savingThrows } = this.statistics;
      const overrides = {};
      if (filled(hd)) overrides.hd = hd;
      if (filled(bab)) {
        overrides.bab = bab;
        if (bab === "custom") overrides.babFormula = babFormula || "0";
      }
      if (filled(skillsPerLevel)) overrides.skillsPerLevel = skillsPerLevel;
      for (const save of SAVES) {
        const { value, custom } = savingThrows[save];
        if (!filled(value)) continue;
        overrides[`savingThrows.${save}.value`] = value;
        if (value === "custom") overrides[`savingThrows.${save}.custom`] = custom || "0";
      }
      return overrides;
    }

    get castingOverride() {
      const { mode, ...casting } = this.statistics.casting;
      if (mode === "remove") return {};
      if (mode !== "replace" || !casting.type) return null;
      return Object.fromEntries(CASTING_KEYS.filter((key) => filled(casting[key])).map((key) => [key, casting[key]]));
    }

    async _onLevelChange(currentLevel = 0, newLevel = 0, { event } = {}) {
      const actor = this.parent.actor;
      if (!actor || currentLevel === newLevel) return;
      const { addItems, removeItems } = pf1.models.item.utils.level;
      if (newLevel > currentLevel) await addItems(this, actor, currentLevel, newLevel, { associatedClass: this.class });
      else await removeItems(this, actor, newLevel, { event });
    }
  };
}
