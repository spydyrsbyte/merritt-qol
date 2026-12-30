function worldActors() {
  const tokens = game.scenes.contents.flatMap((scene) => scene.tokens.contents);
  return [...game.actors, ...tokens.filter((token) => !token.actorLink).map((token) => token.actor).filter(Boolean)];
}

export function languageSpeakers() {
  const speakers = new Map();
  for (const actor of worldActors()) {
    const known = [actor._source.system?.traits?.languages, ...actor.items.map((item) => item._source.system?.languages)];
    for (const key of known.flatMap((languages) => (Array.isArray(languages) ? languages : []))) {
      if (!speakers.has(key)) speakers.set(key, new Set());
      speakers.get(key).add(actor.name);
    }
  }
  return new Map(Array.from(speakers, ([key, names]) => [key, [...names].sort((a, b) => a.localeCompare(b, game.i18n.lang))]));
}
