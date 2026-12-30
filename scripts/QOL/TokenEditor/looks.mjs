import { MODULE_ID } from "../settings.mjs";
import { PROTOTYPE, PUSHED, fitToToken, pf1Size, pushToLinked } from "./linked.mjs";

const LOOKS_FLAG = "tokenLooks";
const LOOK_FLAG = "tokenLook";
const SCALE_KEYS = ["scaleX", "scaleY"];

function looksOwner(actor) {
  return actor.isToken ? actor.token.baseActor ?? actor : actor;
}

export function looksOf(actor) {
  return foundry.utils.deepClone(looksOwner(actor).getFlag(MODULE_ID, LOOKS_FLAG) ?? []);
}

export function saveLooks(actor, looks) {
  return looksOwner(actor).update({ flags: { [MODULE_ID]: { [LOOKS_FLAG]: looks } } });
}

export function tokenSource(actor) {
  return actor.isToken ? actor.token._source : actor.prototypeToken._source;
}

function storedLook(source) {
  return source.flags?.[MODULE_ID]?.[LOOK_FLAG] ?? {};
}

export function activeLook(looks, source) {
  const src = source.texture.src;
  const { id } = storedLook(source);
  return looks.find((look) => look.id === id && look.src === src) ?? looks.find((look) => look.src === src) ?? null;
}

export function currentLook(actor) {
  const source = tokenSource(actor);
  const scale = actor.isToken ? pf1Size(actor, source.flags?.pf1?.staticSize)?.scale || 1 : 1;
  const [placed] = source.randomImg ? actor.getDependentTokens({ linked: true, concreteOnly: true }) : [];
  return {
    id: foundry.utils.randomID(),
    name: source.name,
    rename: false,
    src: source.randomImg ? placed?._source.texture.src ?? actor.img : source.texture.src,
    width: source.width,
    height: source.height,
    scaleX: (source.texture.scaleX || 1) / scale,
    scaleY: (source.texture.scaleY || 1) / scale
  };
}

function lookChanges(source, look) {
  const stored = storedLook(source);
  const renamed = !!stored.givenName && source.name === stored.givenName;
  const ownName = renamed ? stored.ownName : source.name;
  const givenName = look.rename && look.name ? look.name : null;
  const changes = {
    "texture.src": look.src,
    "texture.scaleX": look.scaleX,
    "texture.scaleY": look.scaleY,
    width: look.width,
    height: look.height,
    [`flags.${MODULE_ID}.${LOOK_FLAG}`]: { id: look.id, givenName, ownName: givenName ? ownName : null }
  };
  if (givenName || renamed) changes.name = givenName ?? ownName;
  return changes;
}

export async function switchActor(actor, look) {
  if (actor.isToken) return switchToken(actor.token, look);
  const source = tokenSource(actor);
  const changes = lookChanges(source, look);
  const prototype = foundry.utils.expandObject(changes);
  if (source.randomImg) prototype.randomImg = false;
  await actor.update({ [PROTOTYPE]: prototype }, { [PUSHED]: true });
  await pushToLinked(actor, changes);
}

export async function switchToken(token, look) {
  if (token.isLinked) return switchActor(token.actor, look);
  await token.update(foundry.utils.expandObject(fitToToken(token, lookChanges(token._source, look))));
}

function isAutoScale(token, texture, size) {
  const prototype = token.actor.prototypeToken._source.texture;
  return Object.keys(texture).every((key) => SCALE_KEYS.includes(key)) && SCALE_KEYS.every((key) => texture[key] === size.scale * (prototype[key] || 1));
}

function keepLookScale(token, changes) {
  if (token.isLinked || !token.actor || !changes.texture || "name" in changes) return;
  const { id } = storedLook(token._source);
  const look = id ? activeLook(looksOf(token.actor), token._source) : null;
  const size = look && look.id === id ? pf1Size(token.actor, token.getFlag("pf1", "staticSize")) : null;
  if (!size || !isAutoScale(token, changes.texture, size)) return;
  for (const key of SCALE_KEYS) changes.texture[key] = size.scale * look[key];
}

export function registerLookScale() {
  Hooks.on("preUpdateToken", keepLookScale);
}
