import { MODULE_ID } from "../settings.mjs";
import { DISABLED_FEATURES, enabledFeatures } from "./list.mjs";

let loaded = [];

function storedDisabled(settings) {
  const stored = settings.storage.get("world").getSetting(`${MODULE_ID}.${DISABLED_FEATURES}`)?._source.value;
  if (!stored) return [];
  try {
    const disabled = JSON.parse(stored);
    return Array.isArray(disabled) ? disabled : [];
  } catch (error) {
    console.error(`${MODULE_ID} | The stored feature list is not readable; loading every feature.`, error);
    return [];
  }
}

async function loadFeature({ id, register }) {
  try {
    const main = await import(`../${id}/main.mjs`);
    return { id, register: main[register] };
  } catch (error) {
    console.error(`${MODULE_ID} | ${id} failed to load.`, error);
    return null;
  }
}

export function loadFeaturesBeforeInit() {
  const { prototype } = foundry.Game;
  const { initialize } = prototype;
  prototype.initialize = async function (...args) {
    loaded = (await Promise.all(enabledFeatures(storedDisabled(this.settings)).map(loadFeature))).filter(Boolean);
    return initialize.apply(this, args);
  };
}

export function registerLoadedFeatures() {
  for (const { id, register } of loaded) {
    try {
      register();
    } catch (error) {
      console.error(`${MODULE_ID} | ${id} failed to start.`, error);
    }
  }
}
