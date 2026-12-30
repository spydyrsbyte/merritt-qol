import { MODULE_ID } from "../settings.mjs";

export const PROTOTYPE = "prototypeToken";
export const PUSHED = "merrittQolTokensPushed";
const STATIC_SIZE = "flags.pf1.staticSize";
const SCALES = ["texture.scaleX", "texture.scaleY"];
const SIZE_PATHS = ["width", "height", ...SCALES];
const PROTOTYPE_ONLY = ["actorLink", "randomImg", "appendNumber", "prependAdjective"];

export function pf1Size(actor, fixed) {
  return fixed ? null : actor?.system.getTokenSize?.() ?? null;
}

export function fitToToken(token, changes) {
  const fitted = { ...changes };
  const staticChanged = STATIC_SIZE in changes;
  if (staticChanged) for (const path of SIZE_PATHS) fitted[path] = foundry.utils.getProperty(token.actor.prototypeToken._source, path);
  const size = pf1Size(token.actor, staticChanged ? changes[STATIC_SIZE] === true : token.getFlag("pf1", "staticSize"));
  if (size) {
    if ("width" in fitted) fitted.width = size.w;
    if ("height" in fitted) fitted.height = size.h;
    for (const path of SCALES) if (path in fitted) fitted[path] = size.scale * (fitted[path] || 1);
  }
  for (const path of ["width", "height"]) if (fitted[path] === token._source[path]) delete fitted[path];
  return fitted;
}

export async function pushToLinked(actor, changes) {
  const shared = { ...changes };
  for (const path of PROTOTYPE_ONLY) delete shared[path];
  if (actor.prototypeToken.randomImg) delete shared["texture.src"];
  if (foundry.utils.isEmpty(shared)) return;
  const byScene = new Map();
  for (const token of actor.getDependentTokens({ linked: true, concreteOnly: true })) {
    if (!byScene.has(token.parent)) byScene.set(token.parent, []);
    byScene.get(token.parent).push({ _id: token.id, ...foundry.utils.expandObject(fitToToken(token, shared)) });
  }
  const results = await Promise.allSettled(Array.from(byScene, ([scene, updates]) => scene.updateEmbeddedDocuments("Token", updates)));
  for (const { reason } of results.filter(({ status }) => status === "rejected")) console.error(`${MODULE_ID} | Updating the tokens of ${actor.name} failed.`, reason);
}

function pushPrototype(actor, changed, options, userId) {
  if (userId !== game.user.id || options[PUSHED] || actor.isToken || actor.pack || !(PROTOTYPE in changed)) return;
  const changes = foundry.data.operators.DataFieldOperator.get(changed[PROTOTYPE]);
  if (changes) pushToLinked(actor, foundry.utils.flattenObject(changes));
}

export function registerLinkedTokens() {
  Hooks.on("updateActor", pushPrototype);
}
