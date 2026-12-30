export const DISABLED_FEATURES = "disabledFeatures";

export const FEATURES = Object.freeze([
  { id: "DamageParts", register: "registerDamageParts", requires: [] },
  { id: "HealthLog", register: "registerHealthLog", requires: [] },
  { id: "Coins", register: "registerCoins", requires: [] },
  { id: "Languages", register: "registerLanguages", requires: [] },
  { id: "Scripts", register: "registerScripts", requires: [] },
  { id: "Picks", register: "registerPicks", requires: [] },
  { id: "CharacterSetup", register: "registerCharacterSetup", requires: ["ActorOptions"] },
  { id: "Summary", register: "registerSummary", requires: ["ActorOptions"] },
  { id: "ItemEditor", register: "registerItemEditor", requires: ["ActorOptions"] },
  { id: "TokenEditor", register: "registerTokenEditor", requires: ["ActorOptions"] },
  { id: "ActorOptions", register: "registerActorOptions", requires: [] },
  { id: "Presets", register: "registerPresets", requires: [] },
  { id: "Personal", register: "registerPersonal", requires: [] },
  { id: "PointerAssist", register: "registerPointerAssist", requires: [] },
  { id: "HybridSheet", register: "registerHybridSheet", requires: [] }
]);

export function enabledFeatures(disabled) {
  const off = new Set(disabled);
  return FEATURES.filter(({ id, requires }) => !off.has(id) && !requires.some((other) => off.has(other)));
}
