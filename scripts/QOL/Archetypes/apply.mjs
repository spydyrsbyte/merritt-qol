import { MODULE_ID } from "../settings.mjs";
import { ARCHETYPE_TYPE, CASTING_KEYS, REMOVABLE_LISTS, archetypesOf, classByTag, classFeatureLinks, classLevel, conflictWith, isReplaced, sameFeature, sourceUuid, uniformUuid } from "./data.mjs";
import { replacedPicks, restorePicks } from "../Picks/archetypes.mjs";

const CLASS_FLAG = "archetypes";
const PREVIOUS_FEATURES = "merrittQolPreviousFeatures";
const SPELL_LEVELS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const queues = new WeakMap();

function enqueue(actor, task) {
  const next = (queues.get(actor) ?? Promise.resolve()).then(task).catch((error) => {
    console.error(`${MODULE_ID} | Applying archetypes to "${actor.name}" failed.`, error);
    ui.notifications.error("MERRITT_QOL.Archetypes.Failed", { format: { actor: actor.name } });
  });
  queues.set(actor, next);
  return next;
}

function associations(item) {
  return item.getFlag("pf1", "links.classAssociations") ?? {};
}

function addFeatures(owner, links, level, tag) {
  const supplements = links.map((link) => ({ uuid: link.uuid, level: link.level || 1 })).filter((link) => link.level <= level);
  if (!supplements.length) return null;
  return pf1.models.item.utils.level.addItems({ links: { supplements }, parent: owner }, owner.actor, 0, level, { associatedClass: tag });
}

function replacedItems(cls, archetypes, isNewlyReplaced) {
  const owned = associations(cls);
  const granted = new Set(archetypes.flatMap((item) => Object.keys(associations(item))));
  const gained = new Set(archetypes.flatMap((item) => item.system.gainedFeatures.map((feature) => uniformUuid(feature.uuid))));
  return cls.actor.items.filter((item) => {
    if (item.type === "class" || item.type === ARCHETYPE_TYPE || granted.has(item.id)) return false;
    const uuid = sourceUuid(item);
    if (!uuid) return false;
    if (item.id in owned) return isNewlyReplaced({ uuid, level: owned[item.id] });
    return item.system.class === cls.system.tag && !gained.has(uuid) && isNewlyReplaced({ uuid, level: null });
  });
}

async function syncFeatures(cls, archetypes) {
  const links = classFeatureLinks(cls);
  const previous = cls.getFlag(MODULE_ID, CLASS_FLAG)?.replaced ?? [];
  const replaced = archetypes.flatMap((item) => item.system.replacedFeatures.filter((feature) => !feature.pick).map(({ uuid, level }) => ({ uuid, level })));
  const newlyReplaced = (link) => isReplaced(link, replaced, links) && !isReplaced(link, previous, links);
  const removed = replacedItems(cls, archetypes, newlyReplaced);
  if (removed.length) await cls.actor.deleteEmbeddedDocuments("Item", removed.map((item) => item.id));
  const restored = links.filter((link) => isReplaced(link, previous, links) && !isReplaced(link, replaced, links));
  await addFeatures(cls, restored, classLevel(cls), cls.system.tag);
  if (previous.length || replaced.length) await cls.update({ [`flags.${MODULE_ID}.${CLASS_FLAG}.replaced`]: replaced });
}

async function syncPicks(cls) {
  const flag = `flags.${MODULE_ID}.${CLASS_FLAG}.picks`;
  const stored = cls.getFlag(MODULE_ID, CLASS_FLAG)?.picks ?? [];
  const { ids, picks } = replacedPicks(cls);
  const kept = [...stored, ...picks];
  if (!kept.length) return;
  if (ids.length) {
    await cls.update({ [flag]: kept });
    await cls.actor.deleteEmbeddedDocuments("Item", ids);
  }
  const remaining = await restorePicks(cls.actor, kept);
  if (remaining.length !== kept.length) await cls.update({ [flag]: remaining });
}

function statisticChanges(cls, archetypes, stored) {
  const source = cls._source.system;
  const deletion = () => new foundry.data.operators.ForcedDeletion();
  const overrides = Object.assign({}, ...archetypes.map((item) => item.system.statisticOverrides));
  const originals = new Map((stored.originals ?? []).map((entry) => [entry.path, entry.original]));
  const update = {};
  const kept = [];
  for (const [path, override] of Object.entries(overrides)) {
    const original = originals.has(path) ? originals.get(path) : foundry.utils.getProperty(source, path) ?? null;
    kept.push({ path, original });
    update[`system.${path}`] = override;
  }
  for (const [path, original] of originals) {
    if (!(path in overrides)) update[`system.${path}`] = original ?? deletion();
  }
  return { update, originals: kept };
}

function listChanges(cls, archetypes, stored) {
  const update = {};
  const removed = {};
  for (const key of REMOVABLE_LISTS) {
    const current = cls._source.system[key] ?? [];
    const full = new Set([...current, ...(stored.removed?.[key] ?? [])]);
    const excluded = new Set(archetypes.flatMap((item) => [...item.system.statistics.removed[key]]));
    removed[key] = [...full].filter((id) => excluded.has(id));
    const remaining = [...full].filter((id) => !excluded.has(id));
    if (remaining.length !== current.length || remaining.some((id) => !current.includes(id))) update[`system.${key}`] = remaining;
  }
  return { update, removed };
}

function castingChanges(cls, archetypes, stored) {
  const override = archetypes.map((item) => item.system.castingOverride).filter(Boolean).at(-1) ?? null;
  const original = stored.casting ?? null;
  if (!override && !original) return { update: {}, casting: null, changed: false };
  const source = cls._source.system.casting ?? {};
  const wanted = override ?? original;
  const update = {};
  for (const key of CASTING_KEYS) {
    if ((source[key] ?? null) === (wanted[key] ?? null)) continue;
    update[`system.casting.${key}`] = wanted[key] ?? new foundry.data.operators.ForcedDeletion();
  }
  const saved = original ?? Object.fromEntries(CASTING_KEYS.map((key) => [key, source[key] ?? null]));
  return { update, casting: override ? saved : null, changed: !foundry.utils.isEmpty(update) };
}

async function syncSpellcasting(cls, storedProfile) {
  const actor = cls.actor;
  const tag = cls.system.tag;
  const profiles = actor.items.filter((item) => item.type === "spellcasting");
  const profile = profiles.find((item) => item.system.class === tag);
  const flag = `flags.${MODULE_ID}.${CLASS_FLAG}.profile`;
  if (!cls.system.casting?.type) {
    if (!profile) return;
    await cls.update({ [flag]: profile.toObject() });
    await profile.delete();
    return;
  }
  const { system } = pf1.models.item.SpellcastingModel.fromClassData(cls, profiles.map((item) => item.system.identifier));
  const settings = {
    type: system.type,
    scale: system.scale,
    ability: system.ability,
    kind: system.kind,
    cantrips: { enabled: system.cantrips.enabled },
    slots: { domain: { value: Number(system.slots.domain.formula) || 0 } },
    cl: { formula: system.cl.formula }
  };
  if (profile) await profile.update({ system: settings });
  else {
    const data = storedProfile
      ? foundry.utils.mergeObject(storedProfile, { system: settings }, { inplace: false })
      : pf1.models.item.SpellcastingModel.fromClassData(cls, profiles.map((item) => item.system.identifier));
    await actor.createEmbeddedDocuments("Item", [data], { keepId: !!storedProfile });
  }
  if (storedProfile) await cls.update({ [flag]: null });
}

async function syncSpellsPerDay(cls, archetypes) {
  const stored = cls.getFlag(MODULE_ID, CLASS_FLAG)?.spellsPerDay ?? null;
  const change = archetypes.reduce((sum, item) => sum + (item.system.statistics.spellsPerDay ?? 0), 0);
  if (!change && !stored) return;
  const profile = cls.actor.items.find((item) => item.type === "spellcasting" && item.system.class === cls.system.tag);
  if (!profile) return;
  const key = profile.system.type === "prepared" ? "preparedFormula" : "castsFormula";
  if (stored?.change === change && stored.key === key && stored.profile === profile.id) return;
  const formula = (level, name) => profile._source.system.levels?.[level]?.[name] ?? "";
  const update = {};
  const previous = stored?.profile === profile.id ? stored : null;
  const originals = SPELL_LEVELS.map((level) => previous?.key === key ? previous.originals[level - 1] : formula(level, key));
  if (previous && previous.key !== key) SPELL_LEVELS.forEach((level) => { update[`system.levels.${level}.${previous.key}`] = previous.originals[level - 1]; });
  SPELL_LEVELS.forEach((level) => {
    const original = originals[level - 1];
    update[`system.levels.${level}.${key}`] = change ? [original && `(${original})`, change].filter(Boolean).join(" + ") : original;
  });
  await profile.update(update);
  await cls.update({ [`flags.${MODULE_ID}.${CLASS_FLAG}.spellsPerDay`]: change ? { change, key, profile: profile.id, originals } : null });
}

async function syncStatistics(cls, archetypes) {
  const stored = cls.getFlag(MODULE_ID, CLASS_FLAG) ?? {};
  const statistics = statisticChanges(cls, archetypes, stored);
  const lists = listChanges(cls, archetypes, stored);
  const casting = castingChanges(cls, archetypes, stored);
  const update = { ...statistics.update, ...lists.update, ...casting.update };
  const flag = `flags.${MODULE_ID}.${CLASS_FLAG}`;
  if (foundry.utils.isEmpty(update) && !archetypes.length && !stored.originals) return;
  await cls.update({ ...update, [`${flag}.originals`]: statistics.originals, [`${flag}.removed`]: lists.removed, [`${flag}.casting`]: casting.casting });
  if (casting.changed) await syncSpellcasting(cls, stored.profile ?? null);
}

async function applyArchetypes(actor, tag) {
  const cls = classByTag(actor, tag);
  if (!cls) return;
  const archetypes = archetypesOf(actor, tag);
  await syncFeatures(cls, archetypes);
  await syncPicks(cls);
  await syncStatistics(cls, archetypes);
  await syncSpellsPerDay(cls, archetypes);
}

async function syncGainedFeatures(item, previousRows) {
  if (!item.actor?.items.has(item.id)) return;
  const cls = classByTag(item.actor, item.system.class);
  if (!cls) return;
  const gained = (rows) => rows.filter((row) => row.gained?.uuid).map((row) => ({ uuid: uniformUuid(row.gained.uuid), level: row.level }));
  const before = gained(previousRows);
  const after = gained(item._source.system.features);
  const missingFrom = (list) => (entry) => !list.some((other) => other.uuid === entry.uuid && other.level === entry.level);
  const dropped = before.filter(missingFrom(after));
  const added = after.filter(missingFrom(before));
  const ids = Object.entries(associations(item)).filter(([id, level]) => {
    const feature = item.actor.items.get(id);
    return feature && dropped.some((entry) => sameFeature(entry, { uuid: sourceUuid(feature), level }));
  }).map(([id]) => id);
  if (ids.length) await item.actor.deleteEmbeddedDocuments("Item", ids);
  await addFeatures(item, added, classLevel(cls), item.system.class);
}

function warn(key, format) {
  ui.notifications.warn(`MERRITT_QOL.Archetypes.${key}`, { format });
}

function onPreCreateItem(item) {
  if (item.type !== ARCHETYPE_TYPE || !item.actor) return;
  const tag = item.system.class;
  if (!tag) {
    warn("NoClass", { archetype: item.name });
    return false;
  }
  const cls = classByTag(item.actor, tag);
  if (!cls) {
    warn("ClassMissing", { archetype: item.name, class: item.system.classSource.name || tag, actor: item.actor.name });
    return false;
  }
  const conflict = conflictWith(item.system.replacedFeatures, archetypesOf(item.actor, tag));
  if (conflict) {
    warn("Conflict", { archetype: item.name, other: conflict.other.name, feature: conflict.feature.name });
    return false;
  }
  const links = classFeatureLinks(cls);
  const unknown = item.system.replacedFeatures.filter((feature) => !links.some((link) => link.uuid === feature.uuid));
  if (unknown.length) warn("NotClassFeatures", { class: cls.name, features: unknown.map((feature) => feature.name).join(", ") });
}

function onCreateItem(item, options, userId) {
  if (userId !== game.user.id || item.type !== ARCHETYPE_TYPE || !item.actor) return;
  enqueue(item.actor, () => applyArchetypes(item.actor, item.system.class));
}

function onPreUpdateItem(item, changed, options) {
  if (item.type !== ARCHETYPE_TYPE || !item.actor || !changed.system?.features) return;
  options[PREVIOUS_FEATURES] = foundry.utils.deepClone(item._source.system.features);
}

function onUpdateItem(item, changed, options, userId) {
  if (userId !== game.user.id || item.type !== ARCHETYPE_TYPE || !item.actor) return;
  if (!changed.system?.features && !changed.system?.statistics) return;
  const previousRows = options[PREVIOUS_FEATURES];
  enqueue(item.actor, async () => {
    if (previousRows) await syncGainedFeatures(item, previousRows);
    await applyArchetypes(item.actor, item.system.class);
  });
}

async function removeClassArchetypes(actor, tag) {
  if (classByTag(actor, tag)) return;
  const archetypes = archetypesOf(actor, tag);
  const ids = new Set(archetypes.flatMap((item) => [item.id, ...Object.keys(associations(item))]));
  const existing = [...ids].filter((id) => actor.items.has(id));
  if (existing.length) await actor.deleteEmbeddedDocuments("Item", existing);
}

function onDeleteItem(item, options, userId) {
  const actor = item.actor;
  if (userId !== game.user.id || !actor) return;
  if (item.type === ARCHETYPE_TYPE) enqueue(actor, () => applyArchetypes(actor, item.system.class));
  else if (item.type === "class") enqueue(actor, () => removeClassArchetypes(actor, item.system.tag));
}

function skipReplacedFeatures() {
  const proto = CONFIG.Item.dataModels.class.prototype;
  const onLevelChange = proto._onLevelChange;
  proto._onLevelChange = async function (currentLevel = 0, newLevel = 0, options = {}) {
    const cls = this.parent;
    const actor = cls.actor;
    const replaced = newLevel > currentLevel ? archetypesOf(actor, this.tag).flatMap((item) => item.system.replacedFeatures) : [];
    if (!replaced.length) return onLevelChange.call(this, currentLevel, newLevel, options);
    const links = classFeatureLinks(cls);
    const supplements = links.filter((link) => !isReplaced(link, replaced, links));
    return pf1.models.item.utils.level.addItems({ links: { supplements }, parent: cls }, actor, currentLevel, newLevel, { associatedClass: this.tag });
  };
}

export function registerArchetypeEffects() {
  skipReplacedFeatures();
  Hooks.on("preCreateItem", onPreCreateItem);
  Hooks.on("createItem", onCreateItem);
  Hooks.on("preUpdateItem", onPreUpdateItem);
  Hooks.on("updateItem", onUpdateItem);
  Hooks.on("deleteItem", onDeleteItem);
}
