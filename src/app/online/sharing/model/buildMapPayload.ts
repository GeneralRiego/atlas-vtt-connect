/**
 * Builds a map's payload on the sender's machine, from the saved map Atlas reads (`scenes.readMap`). Images are
 * hashed first (and the background's size read), so the payload never goes out without its art.
 */
import type { CollectionGridDefaults, InitiativeRules, ScenesApi } from '@atlas-vtt/api-types';
import { imageDimensions } from '../../../imageProcessing/imageDimensions';
import { ASSET_LIMITS, mimeForPath, sceneAssetIds, type Hasher } from '../../assets/assetIds';
import type { ImageFiles } from '../../scene/AssetRegistry';
import { FogCoverage } from '../../scene/FogCoverage';
import type { PlayerViewRules } from '../../scene/playerViewRules';
import { projectForPlayers, type ProjectionInput } from '../../scene/projectForPlayers';
import { createProjectionMemo, fogTruncated, projectFog, type ProjectionMemo } from '../../scene/projectRecords';
import { setOwn } from '../../scene/sceneDiff';
import type { MapSize } from '../../scene/sceneTypes';
import { clippedPinText, IMAGE_REF_PREFIX, MAP_PAYLOAD_FORMAT, NOTE_REF_PREFIX, type FullMapPayload, type PlayerSafeMapPayload, type SharedPin } from './mapPayload';
import { pinFootprint } from './pinFootprint';
import { readablePins, type SharedMapFile } from './sharedMapFile';

/** A saved map: its file's map data, the state the projection reads, and the scene settings a full share carries. */
export interface SharedMapSource {
  map: SharedMapFile;
  state: ProjectionInput;
  extra: Record<string, unknown>;
  /**
   * The saved scene has dynamic lighting on, whether or not this device has the feature switched on; null when Atlas
   * did not say (no `lighting` in what it read), which a player-safe share treats as lit.
   */
  lit: boolean | null;
}

/**
 * Why a lit map is never shared player-safe: what its players see is decided by sight and light,
 * which a share does not work out yet, so it would hold tokens and pins no player token sees.
 */
export const LIT_MAP_NOT_PLAYER_SAFE = 'Este mapa tiene la iluminación dinámica activada, así que aún no se puede compartir en versión para jugadores: incluiría tokens y marcadores que ningún jugador ve. Compártelo completo (como lo ve otro máster) o apaga antes su iluminación.';

/** Atlas read the map without saying whether its lighting is on: a player-safe share cannot rule lighting out. */
export const LIGHTING_UNKNOWN_NOT_PLAYER_SAFE = 'Atlas VTT no ha dicho si este mapa tiene iluminación dinámica, así que no se puede compartir en versión para jugadores. Compártelo completo (como lo ve otro máster) o actualiza Atlas VTT.';

/**
 * As live play's `FOG_TRUNCATED_NOTICE`: the map has more fog than players can be sent, or fog the share cannot
 * carry (`fogTruncated`), so what it hides cannot be proven hidden.
 */
export const FOG_TRUNCATED_NOT_PLAYER_SAFE = 'Este mapa tiene demasiada niebla para compartirlo en versión para jugadores: podría incluir lo que la niebla oculta. Compártelo completo (como lo ve otro máster) o borra la niebla y píntala con menos trazos.';

export interface MapImages {
  /** Vault path → fingerprint, for the background and token images that could be hashed. */
  fingerprints: ReadonlyMap<string, string>;
  size: MapSize;
}

export interface PayloadContext {
  rules: PlayerViewRules;
  collectionGrid: CollectionGridDefaults | null;
  /** The cone angle the sender's measure tool opens on this map (`rules.forMap`), the same as in live play. */
  coneAngle: number;
  /** The initiative rules of the map's collection, which say whether the list is by sides before a fight (`projectSides`). */
  initiativeRules: InitiativeRules;
  images: MapImages;
  /** The item id of a ticked note this recipient gets; null for any other path. */
  noteItem(path: string): string | null;
  /** Item ids of every ticked note this recipient gets. */
  linked: string[];
  /** Whether a string is a path in the sender's vault (cleared from full shares unless it is an image or a ticked note). */
  isFile(path: string): boolean;
}

const SHARED_SCENE_ID = 'shared-map';
const UNLIT = { enabled: false, ambient: 1 } as const;

/**
 * Reads a saved map through Atlas (`scenes.readMap`, migrated); null when there is none or it cannot be read.
 * Atlas 1.13.0 and later also give the pins, walls, lights, light zones, camera, token settings and whether the
 * initiative tracker was open, which the payloads carry as the fork's did; an older Atlas gives none of them, so a
 * map shared from it has none, and its initiative list counts as closed.
 */
export async function readSharedMap(scenes: Pick<ScenesApi, 'readMap'>, mapPath: string): Promise<SharedMapSource | null> {
  const read = await readSharedMapOrError(scenes, mapPath);
  return read === UNREADABLE_MAP ? null : read;
}

/** Atlas could not read the map file (it exists): a share of it is refused, and the dialog says why. */
export const UNREADABLE_MAP = 'unreadable';

/** As `readSharedMap`, telling a file Atlas could not read (`UNREADABLE_MAP`) from one that is not there (null). */
export async function readSharedMapOrError(scenes: Pick<ScenesApi, 'readMap'>, mapPath: string): Promise<SharedMapSource | typeof UNREADABLE_MAP | null> {
  let saved: Awaited<ReturnType<ScenesApi['readMap']>>;
  try {
    saved = await scenes.readMap(mapPath);
  } catch {
    return UNREADABLE_MAP;
  }
  if (!saved) return null;
  const { tokens, texts, drawings, fog } = saved.objects;
  // The fork's map file shape: pins, walls, lights and light zones among the objects, the camera beside them. A field
  // this Atlas does not hand out is left out, so a map read from an older Atlas makes the same payload as before.
  const lighting = {
    ...(saved.walls !== undefined ? { walls: saved.walls } : {}), ...(saved.lights !== undefined ? { lights: saved.lights } : {}),
    ...(saved.lightZones !== undefined ? { lightZones: saved.lightZones } : {}),
  };
  const map: SharedMapFile = {
    background: saved.background, grid: saved.grid, objects: { tokens, texts, drawings, fog, pins: readablePins(saved.pins), ...lighting },
    ...(saved.camera !== undefined ? { camera: saved.camera } : {}),
  };
  const trackerOpen = saved.initiativeTrackerOpen === true;
  // The projection checks every field it reads, as for a live store. The GM's map path is never part of it.
  const state: ProjectionInput = {
    background: saved.background, grid: saved.grid, objects: saved.objects, widgets: saved.widgets,
    initiative: saved.initiative, initiativeTrackerOpen: trackerOpen, mapPath: null, lighting: saved.lighting ?? UNLIT,
  };
  const extra = {
    widgetSettings: saved.widgets.settings, widgetValues: saved.widgets.values, initiative: saved.initiative,
    ...(saved.initiativeTrackerOpen !== undefined ? { initiativeTrackerOpen: trackerOpen } : {}),
    ...(saved.tokenSettings !== undefined ? { tokenSettings: saved.tokenSettings } : {}),
  };
  return { map, state, extra, lit: saved.lighting === undefined ? null : saved.lighting.enabled === true };
}

/** The background and token images of a map. */
export function imagePathsOf(map: SharedMapFile): string[] {
  const paths = new Set<string>();
  if (map.background) paths.add(map.background);
  for (const token of Object.values(map.objects.tokens)) if (token.imagePath) paths.add(token.imagePath);
  return [...paths];
}

export async function hashMapImages(
  map: SharedMapFile, files: ImageFiles, hash: Hasher,
  dimensions: (bytes: ArrayBuffer) => Promise<MapSize | null> = (bytes) => imageDimensions(new Blob([bytes])),
): Promise<MapImages> {
  const fingerprints = new Map<string, string>();
  let size: MapSize = { width: 0, height: 0 };
  for (const path of imagePathsOf(map)) {
    const stat = files.stat(path);
    if (!stat || stat.size > ASSET_LIMITS.fileBytes || !mimeForPath(path)) continue;
    try {
      const bytes = await files.read(path);
      fingerprints.set(path, await hash(bytes));
      if (path === map.background) size = (await dimensions(bytes)) ?? size;
    } catch {
      // an unreadable image is left out, as online play does
    }
  }
  return { fingerprints, size };
}

/**
 * Why a map cannot be shared player-safe, null when it can: it is lit, or its lighting is unknown, or its fog cannot be
 * sent whole. The share dialog, the catalogue and the payload all ask this, so they refuse the same maps.
 */
export function playerSafeRefusal(source: SharedMapSource, memo: ProjectionMemo = createProjectionMemo()): string | null {
  if (source.lit === true) return LIT_MAP_NOT_PLAYER_SAFE;
  if (source.lit === null) return LIGHTING_UNKNOWN_NOT_PLAYER_SAFE;
  return fogTruncated(source.map.objects.fog, memo) ? FOG_TRUNCATED_NOT_PLAYER_SAFE : null;
}

/** Null for a map `playerSafeRefusal` refuses: a player-safe share of it is never built. */
export function playerSafePayload(source: SharedMapSource, name: string, context: PayloadContext): PlayerSafeMapPayload | null {
  const memo = createProjectionMemo();
  if (playerSafeRefusal(source, memo) !== null) return null;
  const coverage = FogCoverage.fromPlayerFog(projectFog(source.map.objects.fog, memo));
  const scene = projectForPlayers(source.state, {
    sceneId: SHARED_SCENE_ID, rules: context.rules, coverage, mapSize: context.images.size,
    assets: { idFor: (path) => (path ? context.images.fingerprints.get(path) ?? null : null) },
    collectionGrid: context.collectionGrid, coneAngle: context.coneAngle, initiativeRules: context.initiativeRules,
  }, memo);
  // Pins players cannot see (GM-only, or not every cell of where Atlas draws them proven revealed: ruling F-POS,
  // `pinFootprint`, a linked hex whole) and pins whose note is not ticked are left out.
  const pins: SharedPin[] = Object.values(source.map.objects.pins).flatMap((pin): SharedPin[] => {
    if (pin.gmOnly || !coverage.reveals(pinFootprint(pin, source.map.grid), context.images.size)) return [];
    const note = context.noteItem(pin.notePath);
    if (!note) return [];
    return [{ x: pin.x, y: pin.y, note, ...(pin.icon ? { icon: clippedPinText(pin.icon) } : {}), ...(pin.label ? { label: clippedPinText(pin.label) } : {}), ...(pin.hex ? { hex: true } : {}) }];
  });
  const tokenNotes: Record<string, string> = {};
  for (const id of Object.keys(scene.tokens)) {
    const token = source.map.objects.tokens[id];
    const path = token && 'notePath' in token && token.notePath ? token.notePath : token && 'statblockPath' in token ? token.statblockPath : undefined;
    const note = path ? context.noteItem(path) : null;
    if (note) setOwn(tokenNotes, id, note);
  }
  return { format: MAP_PAYLOAD_FORMAT, mode: 'player-safe', name, scene, pins, tokenNotes, notes: [...context.linked], images: sceneAssetIds(scene, { video: false }) };
}

/** Keys that hold vault paths (`notePath`, `imagePath`, `notePaths`, an audio's `path`, the `background`), and everything nested under them. A new `*Path` field is covered by its name. */
export const PATH_KEY = /paths?$|^background$/i;

/** `value` with `replace` applied to every string in it, told whether the string sits under a path key. */
export function replaceStrings(value: unknown, replace: (text: string, underPathKey: boolean) => string, underPathKey = false): unknown {
  if (typeof value === 'string') return replace(value, underPathKey);
  if (Array.isArray(value)) return value.map((item: unknown) => replaceStrings(item, replace, underPathKey));
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, item]): [string, unknown] => [key, replaceStrings(item, replace, underPathKey || PATH_KEY.test(key))]));
  }
  return value;
}

export function fullPayload(source: SharedMapSource, name: string, context: PayloadContext): FullMapPayload {
  const { map } = source;
  const body = { background: map.background, grid: map.grid, objects: map.objects, camera: map.camera, ...source.extra };
  // Paths go by key, whether or not the file exists: only images and ticked notes stay, as references.
  // Any other string that is an existing file is cleared too, wherever it is.
  const replaced = replaceStrings(body, (text, underPathKey) => {
    const image = context.images.fingerprints.get(text);
    if (image) return `${IMAGE_REF_PREFIX}${image}`;
    const note = context.noteItem(text);
    if (note) return `${NOTE_REF_PREFIX}${note}`;
    return underPathKey || context.isFile(text) ? '' : text;
  }) as Record<string, unknown>;
  return {
    format: MAP_PAYLOAD_FORMAT, mode: 'full', name, map: replaced,
    notes: [...context.linked], images: [...new Set(context.images.fingerprints.values())],
  };
}
