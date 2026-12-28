import { MODULE_ID } from "../settings.mjs";
import { NEEDS_FIELD } from "./needs.mjs";
import { waitingAccepts } from "./waiting.mjs";

function createNeedsFilter() {
  const { filters } = pf1.applications.compendiumBrowser;

  return class NeedsFilter extends filters.BaseFilter {
    static id = `${MODULE_ID}-needs`;
    static label = "MERRITT_QOL.Picks.Needs.Label";
    static indexField = NEEDS_FIELD;
    static persistent = true;

    get active() {
      return !!waitingAccepts();
    }

    applyFilter(entry) {
      return waitingAccepts()?.(entry, entry.uuid) ?? true;
    }

    hasChoices() {
      return false;
    }
  };
}

export function registerNeedsFilter() {
  Hooks.once("setup", () => {
    pf1.applications.compendiumBrowser.FeatBrowser.filterClasses.push(createNeedsFilter());
  });
}
