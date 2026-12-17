import type { SQLiteDatabase } from 'expo-sqlite';
import { getMeta, setMeta } from '../store/localStore';
import type { Store, RouteStoreItem, StoreStatus } from '../types';

/** Snapshot de solo-lectura del plano de lectura (ruta + tiendas), para cold-start offline. */
export interface RouteSnapshot {
  route_id: string;
  route_date: string;   // YYYY-MM-DD de la ruta cacheada
  cached_at: string;    // ISO — cuándo se guardó
  stores: Store[];      // tiendas ya ordenadas según la ruta
}

/** Resultado de cargar la ruta online (éxito trae los datos; fallo no). */
export type OnlineResult =
  | { ok: true; route_id: string; route_date: string; stores: Store[] }
  | { ok: false };

/** Qué debe renderizar la UI tras intentar cargar la ruta. */
export type RouteLoad =
  | { source: 'online'; route_id: string; route_date: string; stores: Store[] }
  | { source: 'cache'; route_id: string; route_date: string; stores: Store[] }
  | { source: 'error' }
  | { source: 'stale' }; // offline y la copia guardada es de otro día

/**
 * Puro: network-first con fallback a caché. Online gana; si falla, caché SOLO si es de
 * `today` (día local YYYY-MM-DD): offline a primera hora, la copia de ayer abría la
 * jornada con la ruta de ayer (BUG-043). Sin copia, error.
 */
export function resolveRouteLoad(online: OnlineResult, cached: RouteSnapshot | null, today: string): RouteLoad {
  if (online.ok) {
    return { source: 'online', route_id: online.route_id, route_date: online.route_date, stores: online.stores };
  }
  if (cached && cached.route_date !== today) return { source: 'stale' };
  if (cached) {
    return { source: 'cache', route_id: cached.route_id, route_date: cached.route_date, stores: cached.stores };
  }
  return { source: 'error' };
}

/** Forma mínima de una visita persistida que necesitamos para reconstruir el estado de la ruta. */
export interface RecordedVisit {
  store_id: string;
  status: string;         // 'completed' | 'skipped' | 'anomaly' (texto guardado en SQLite)
  check_in_time: string;  // ISO — desempata cuando hay varias visitas de la misma tienda
}

const KNOWN_STATUSES: ReadonlySet<StoreStatus> = new Set(['completed', 'skipped', 'anomaly']);

/**
 * Puro: reproyecta el estado de la ruta a partir de las visitas ya registradas hoy.
 * `routeItems` es efímero (se reconstruye en cada recarga), pero las visitas viven en
 * SQLite. Sin esta fusión, cualquier recarga (refresh de token, reconexión, foreground)
 * dejaba todas las tiendas en 'pending' y el conteo colapsaba al último registro.
 * Para cada tienda con visita, aplica el status de la visita MÁS RECIENTE.
 */
export function mergeRecordedStatuses(
  items: RouteStoreItem[],
  visits: RecordedVisit[],
): RouteStoreItem[] {
  const latestByStore = new Map<string, RecordedVisit>();
  for (const v of visits) {
    if (!KNOWN_STATUSES.has(v.status as StoreStatus)) continue;
    const prev = latestByStore.get(v.store_id);
    if (!prev || v.check_in_time > prev.check_in_time) latestByStore.set(v.store_id, v);
  }
  return items.map((item) => {
    const v = latestByStore.get(item.store.store_id);
    return v ? { ...item, status: v.status as StoreStatus } : item;
  });
}

export function serializeSnapshot(snapshot: RouteSnapshot): string {
  return JSON.stringify(snapshot);
}

/** Puro: parsea el blob del meta; null si no existe o está corrupto (nunca lanza). */
export function parseSnapshot(raw: string | null): RouteSnapshot | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RouteSnapshot;
  } catch {
    return null;
  }
}

/** Puro: la misma copia con las coordenadas nuevas para esa tienda. */
export function withStoreGps(snapshot: RouteSnapshot, storeId: string, lat: number, lng: number): RouteSnapshot {
  return {
    ...snapshot,
    stores: snapshot.stores.map((s) => (s.store_id === storeId ? { ...s, master_lat: lat, master_lng: lng } : s)),
  };
}

const key = (userId: string) => `route_snapshot:${userId}`;

export async function saveRouteSnapshot(db: SQLiteDatabase, userId: string, snapshot: RouteSnapshot): Promise<void> {
  await setMeta(db, key(userId), serializeSnapshot(snapshot));
}

export async function loadRouteSnapshot(db: SQLiteDatabase, userId: string): Promise<RouteSnapshot | null> {
  return parseSnapshot(await getMeta(db, key(userId)));
}

/** Sin copia guardada no hace nada: la crea la proxima carga online de la ruta. */
export async function updateSnapshotStoreGps(db: SQLiteDatabase, userId: string, storeId: string, lat: number, lng: number): Promise<void> {
  const snapshot = await loadRouteSnapshot(db, userId);
  if (snapshot) await saveRouteSnapshot(db, userId, withStoreGps(snapshot, storeId, lat, lng));
}
