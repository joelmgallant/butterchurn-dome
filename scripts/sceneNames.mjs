// The scene names as the plain scripts need them. Kept in step with SCENE_NAMES and
// FORMATION_NAMES in src/web/scenes/types.ts, which a plain script cannot import;
// tests/scriptNames.test.ts fails if the two drift apart.
export const FORMATIONS = ["particles", "orb", "fountain", "vortex", "galaxy", "ribbons", "rain", "ring"];
export const SCENE_ORDER = ["dome", "tunnel", "shards", "terrain", ...FORMATIONS];
