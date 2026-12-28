import { MODULE_ID } from "../settings.mjs";
import { ARCHETYPE_TYPE, archetypesOf, classFeatureLinks, conflictWith, replacedFeaturesOf, sourceUuid } from "./data.mjs";

const INDEX_FIELDS = ["system.class", "system.features"];

async function packArchetypes(pack) {
  const index = await pack.getIndex({ fields: INDEX_FIELDS });
  return index.filter((entry) => entry.type === ARCHETYPE_TYPE).map((entry) => ({
    uuid: entry.uuid,
    name: entry.name,
    tag: entry.system?.class,
    replaced: replacedFeaturesOf(entry.system?.features ?? []),
    location: pack.title
  }));
}

async function knownArchetypes(tag) {
  const packs = game.packs.filter((pack) => pack.documentName === "Item" && pack.visible && pack.index.some((entry) => entry.type === ARCHETYPE_TYPE));
  const compendium = (await Promise.all(packs.map(packArchetypes))).flat();
  const world = game.items.filter((item) => item.type === ARCHETYPE_TYPE && item.visible).map((item) => ({
    uuid: item.uuid,
    name: item.name,
    tag: item.system.class,
    replaced: item.system.replacedFeatures,
    location: game.i18n.localize("MERRITT_QOL.Archetypes.Picker.World")
  }));
  return [...world, ...compendium].filter((entry) => entry.tag === tag);
}

function optionLabel(entry, repeated, conflict) {
  const name = repeated ? game.i18n.format("MERRITT_QOL.Archetypes.Picker.From", { name: entry.name, location: entry.location }) : entry.name;
  if (!conflict) return name;
  return game.i18n.format("MERRITT_QOL.Archetypes.Picker.Conflict", { name, other: conflict.other.name, feature: conflict.feature.name });
}

export async function archetypeChoices(cls) {
  const tag = cls.system.tag;
  const owned = archetypesOf(cls.actor, tag);
  const ownedSources = new Set(owned.map(sourceUuid));
  const features = new Set(classFeatureLinks(cls).map((link) => link.uuid));
  const known = await knownArchetypes(tag);
  const fits = (entry) => !entry.replaced.length || entry.replaced.some((feature) => features.has(feature.uuid));
  const fitting = new Set(known.filter(fits).map((entry) => entry.name));
  const offered = known.filter((entry) => !ownedSources.has(entry.uuid) && (fits(entry) || !fitting.has(entry.name)));
  return offered.map((entry) => {
    const conflict = conflictWith(entry.replaced, owned);
    const repeated = offered.some((other) => other !== entry && other.name === entry.name);
    return { uuid: entry.uuid, label: optionLabel(entry, repeated, conflict), disabled: !!conflict };
  }).sort((a, b) => pf1.utils.i18n.sortCollator.compare(a.label, b.label));
}

export async function addArchetype(actor, uuid) {
  const source = await fromUuid(uuid);
  if (!source) return null;
  const data = source.inCompendium
    ? game.items.fromCompendium(source, { clearFolder: true, clearSort: true })
    : source.clone({}, { addSource: true }).toObject();
  const [created] = await actor.createEmbeddedDocuments("Item", [data]);
  return created ?? null;
}

export function activatePicker(section, actor) {
  const select = section.querySelector("[data-archetype-choice]");
  const button = section.querySelector("[data-archetype-add]");
  if (!select || !button) return;
  select.addEventListener("change", (event) => {
    event.stopPropagation();
    button.disabled = !select.value;
  });
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      await addArchetype(actor, select.value);
    } catch (error) {
      console.error(`${MODULE_ID} | Adding an archetype to "${actor.name}" failed.`, error);
      ui.notifications.error("MERRITT_QOL.Archetypes.Failed", { format: { actor: actor.name } });
    } finally {
      button.disabled = !select.value;
    }
  });
}
