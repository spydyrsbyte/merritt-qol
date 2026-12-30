import { registerArchetypes } from "./QOL/Archetypes/main.mjs";
import { registerFeaturesMenu } from "./QOL/Features/config.mjs";
import { loadFeaturesBeforeInit, registerLoadedFeatures } from "./QOL/Features/loader.mjs";

loadFeaturesBeforeInit();
Hooks.once("init", registerFeaturesMenu);
Hooks.once("init", registerArchetypes);
Hooks.once("init", registerLoadedFeatures);
