import { registerAdapting } from "./adapt.mjs";
import { registerNeedsFilter } from "./browser.mjs";
import { registerPickLinks } from "./links.mjs";
import { registerPickListing } from "./listing.mjs";
import { registerWaiting } from "./waiting.mjs";

export function registerPicks() {
  registerNeedsFilter();
  registerAdapting();
  registerWaiting();
  registerPickListing();
  registerPickLinks();
}
