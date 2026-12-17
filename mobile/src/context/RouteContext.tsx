import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import * as Location from 'expo-location';
import { Alert, AppState } from 'react-native';
import { useAuth } from './AuthContext';
import { insertVisit, insertCompetitionReport, getTodayVisits, insertAnomalyProducts, insertRestockProducts } from '../services/db';
import { fetchTodayRoute, fetchStoresByIds } from '../services/routesApi';
import { resolveRouteLoad, saveRouteSnapshot, loadRouteSnapshot, mergeRecordedStatuses, updateSnapshotStoreGps, type OnlineResult } from '../services/routeCache';
import { captureWithFreshFix, type LatLng } from '../services/storeGps';
import { useSyncCtx } from './SyncContext';
import { getDb } from '../store/localStore';
import { resolveToday, startSession as ssStart, endSession as ssEnd, closeStaleSessions, isAdhocSession } from '../session/sessionStore';
import { logEvent } from '../diagnostics/log';
import { APP_VERSION, OTA_ID } from '../diagnostics/version';
import { withDeadline, withTimeout } from '../utils/withTimeout';
import { startTracking, stopBackground, ensureTracking, requestPermissions, requestBatteryExemption } from '../location/locationTracker';
import { ensureSpecialRoute, localDay, resolveStartRoute } from '../services/adhocRoute';
import { supabase } from '../services/supabase';
import type { RouteStoreItem, VisitRecord, StoreStatus, GPSState, CompetitionReportRecord, Store } from '../types';

interface RouteContextValue {
  routeItems: RouteStoreItem[];
  routeLoading: boolean;
  routeError: string | null;
  routeDate: string | null;
  routeFromCache: boolean;
  reloadRoute: () => void;
  sessionActive: boolean;
  sessionEnded: boolean;
  /** true cuando la jornada de hoy ya se leyo de SQLite (antes, sessionActive/Ended son solo el valor inicial). */
  sessionResolved: boolean;
  gpsState: GPSState;
  currentLocation: { lat: number; lng: number } | null;
  completedCount: number;
  totalCount: number;
  routeMode: 'normal' | 'special';
  setRouteMode: (mode: 'normal' | 'special') => void;
  addStoreToRoute: (store: Store) => void;
  removeStoreFromRoute: (storeId: string) => void;
  startSession: () => Promise<void>;
  endSession: () => Promise<void>;
  startAdhocReport: (store: Store) => Promise<void>;
  stopAdhocGps: () => void;
  recordVisit: (
    storeId: string,
    record: VisitRecord,
    competitionReport?: CompetitionReportRecord,
  ) => Promise<void>;
  captureStoreGps: (storeId: string) => Promise<{ ok: boolean; coords?: LatLng }>;
}

const RouteContext = createContext<RouteContextValue | null>(null);

export function RouteProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();

  const [routeItems, setRouteItems] = useState<RouteStoreItem[]>([]);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeDate, setRouteDate] = useState<string | null>(null);
  const [routeFromCache, setRouteFromCache] = useState(false);
  const [sessionActive, setSessionActive] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [sessionResolved, setSessionResolved] = useState(false);
  const [gpsState, setGpsState] = useState<GPSState>('idle');
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [routeMode, setRouteModeState] = useState<'normal' | 'special'>('normal');

  const routeId = useRef<string | null>(null);
  const stopWatchRef = useRef<null | (() => void)>(null);
  const startingRef = useRef(false); // guard de re-entrada para no crear sesiones duplicadas
  // Día local con el que se cargó la ruta. Si la app queda abierta de un día para otro,
  // la ruta de ayer seguía en pantalla y "Empezar Ruta" abría la jornada con ella.
  const loadedDayRef = useRef<string | null>(null);
  const { flushNow, refreshCount } = useSyncCtx();

  const loadRoute = useCallback(async () => {
    if (!user) return;
    loadedDayRef.current = localDay(new Date());
    setRouteLoading(true);
    setRouteError(null);
    try {
      // 1) Intento online. Un null autoritativo ("sin ruta asignada hoy") NO cae a caché.
      let online: OnlineResult;
      try {
        const picked = await fetchTodayRoute(user.id);
        if (!picked) {
          setRouteItems([]);
          setRouteDate(null);
          setRouteFromCache(false);
          return;
        }
        const stores = await fetchStoresByIds(picked.store_ids);
        online = { ok: true, route_id: picked.route_id, route_date: picked.route_date, stores };
      } catch {
        online = { ok: false };
      }

      // 2) Fallback a caché sólo si el online falló (offline / red caída).
      const db = await getDb();
      const cached = online.ok ? null : await loadRouteSnapshot(db, user.id);
      const result = resolveRouteLoad(online, cached, localDay(new Date()));
      const failed = result.source === 'error' || result.source === 'stale';
      await logEvent(db, failed ? 'warn' : 'info', 'route_load', result.source, user.id);

      if (failed) {
        // Sin ruta válida: no dejar en pantalla (ni en routeId) la de una carga anterior.
        routeId.current = null;
        setRouteItems([]);
        setRouteError(result.source === 'stale'
          ? 'Sin conexión: la ruta de hoy todavía no está en el teléfono. Conéctate y toca Reintentar.'
          : 'No se pudo cargar la ruta y no hay copia guardada. Conéctate al menos una vez.');
        setRouteFromCache(false);
        return;
      }

      routeId.current = result.route_id;
      // Reproyectar el estado desde las visitas ya registradas hoy (SQLite). routeItems
      // es efímero: sin esta fusión, cada recarga (refresh de token, reconexión, foreground)
      // dejaba todas las tiendas en 'pending' y el conteo colapsaba al último registro.
      const baseItems = result.stores.map((store, i) => ({ store, order: i + 1, status: 'pending' as StoreStatus }));
      const todayVisits = await getTodayVisits(db, user.id).catch(() => []);
      setRouteItems(mergeRecordedStatuses(baseItems, todayVisits));
      setRouteDate(result.route_date);
      setRouteFromCache(result.source === 'cache');

      // 3) En éxito online, refrescar el snapshot para el próximo cold-start offline (no bloquea).
      if (result.source === 'online') {
        saveRouteSnapshot(db, user.id, {
          route_id: result.route_id,
          route_date: result.route_date,
          cached_at: new Date().toISOString(),
          stores: result.stores,
        }).catch((e) => console.warn('[route] no se pudo cachear la ruta:', (e as { message?: string })?.message ?? e));
      }
    } finally {
      setRouteLoading(false);
    }
    // Depende solo del id: un refresh de token reemplaza el objeto `user` pero
    // mantiene el mismo id, así que la ruta NO debe recargarse (y borrar el progreso).
  }, [user?.id]);

  useEffect(() => { loadRoute(); }, [loadRoute]);

  // Derive session state from SQLite via sessionStore
  const deriveState = useCallback(async () => {
    if (!user) return;
    if (loadedDayRef.current && loadedDayRef.current !== localDay(new Date())) await loadRoute();
    let state: 'NONE' | 'ACTIVE' | 'ENDED' = 'NONE';
    let session: Awaited<ReturnType<typeof resolveToday>>['session'] = null;
    let db: Awaited<ReturnType<typeof getDb>>;
    try {
      db = await getDb();
      await closeStaleSessions(db, user.id);
      ({ state, session } = await resolveToday(db, user.id));
    } catch (e) {
      // Un app de campo nunca se queda en blanco: si falla la lectura, jornada NONE.
      console.warn('[route] no se pudo resolver la jornada:', (e as { message?: string })?.message ?? e);
      setSessionResolved(true);
      return;
    }
    setSessionActive(state === 'ACTIVE');
    setSessionEnded(state === 'ENDED');
    setSessionResolved(true);
    if (state === 'ACTIVE') {
      setGpsState('searching');
      try {
        stopWatchRef.current?.();
        stopWatchRef.current = null;
        // Jornada de reporte suelto: solo GPS en primer plano. Si una version anterior dejo
        // el servicio de fondo encendido para ella, se apaga.
        const adhoc = await isAdhocSession(db, session?.session_id);
        if (adhoc) await stopBackground().catch(() => {});
        stopWatchRef.current = await startTracking(({ lat, lng }) => {
          setCurrentLocation({ lat, lng });
          setGpsState('found');
        }, { background: !adhoc });
        await ensureTracking(user.id);
      } catch (e) {
        setGpsState('error');
        console.warn('[route] no se pudo reanudar el tracking:', (e as { message?: string })?.message ?? e);
      }
    }
  }, [user, loadRoute]);

  useEffect(() => {
    deriveState();
    return () => { stopWatchRef.current?.(); stopWatchRef.current = null; };
  }, [deriveState]);

  // Watchdog: when returning to foreground, reassure background tracking is running
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' || !user) return;
      ensureTracking(user.id);
      // Nuevo día con la app en memoria: recargar ruta y jornada.
      if (loadedDayRef.current && loadedDayRef.current !== localDay(new Date())) deriveState();
    });
    return () => sub.remove();
  }, [user, deriveState]);

  async function startSession() {
    // Guard de re-entrada: ignora toques repetidos / re-renders mientras ya se
    // está arrancando o hay sesión activa (evita crear sesiones duplicadas).
    if (!user || startingRef.current || sessionActive) return;
    startingRef.current = true;
    try {
      const perms = await requestPermissions();
      if (!perms.foreground) { setGpsState('error'); return; }
      await requestBatteryExemption();
      const db = await getDb();
      // Doble chequeo contra SQLite: si ya hay jornada activa hoy (carrera), derivar en vez de duplicar.
      const existing = await resolveToday(db, user.id);
      if (existing.state === 'ACTIVE') { setSessionActive(true); setSessionEnded(false); return; }

      // El fix de GPS no debe bloquear el arranque: precisión Balanced (rápida) con
      // timeout de 3s. Si no llega, la sesión arranca sin coords y el tracker las
      // completa a los pocos segundos (evita que "Empezar Ruta" se sienta trabado).
      let lat: number | null = null, lng: number | null = null;
      const pos = await withTimeout(
        Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
        3000,
        null,
      );
      if (pos) {
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      }
      const startRouteId = await resolveStartRoute(routeId.current, routeItems[0]?.store.store_id, (storeId) =>
        withDeadline(ensureSpecialRoute(supabase, user.id, storeId, localDay(new Date())), 15_000, 'ruta especial'),
      );
      if (!startRouteId) {
        await logEvent(db, 'warn', 'session_start_blocked', 'sin ruta valida', user.id);
        Alert.alert(
          'No se pudo empezar la ruta',
          'No tienes ruta asignada hoy y no se pudo crear una especial. Revisa tu conexión o pide que te asignen una ruta.',
        );
        return;
      }
      await ssStart(db, { userId: user.id, routeId: startRouteId, startLat: lat, startLng: lng, appVersion: APP_VERSION, otaId: OTA_ID });
      if (lat != null) setCurrentLocation({ lat, lng: lng! });
      setSessionActive(true);
      setSessionEnded(false);
      setGpsState(lat != null ? 'found' : 'searching');
      stopWatchRef.current?.();
      stopWatchRef.current = null;
      stopWatchRef.current = await startTracking(({ lat: a, lng: b }) => {
        setCurrentLocation({ lat: a, lng: b });
        setGpsState('found');
      });
      flushNow();
    } finally {
      startingRef.current = false;
    }
  }

  async function endSession() {
    setSessionActive(false);
    setSessionEnded(true);
    setGpsState('idle');
    setCurrentLocation(null);
    stopWatchRef.current?.();
    stopWatchRef.current = null;
    await stopBackground();
    if (user) {
      const db = await getDb();
      await ssEnd(db, user.id);
    }
    flushNow();
    refreshCount();
  }

  /**
   * Reporte suelto: asegura la ruta especial del dia, abre la jornada si hace
   * falta (marcada como suelta en `adhoc_session_id`) y enciende solo el GPS de
   * primer plano. NUNCA arranca el servicio de fondo; si ya hay una jornada normal
   * con su servicio de fondo corriendo, ese servicio se deja como esta
   * (spec, Decision 4).
   */
  async function startAdhocReport(store: Store) {
    if (!user) throw new Error('sin usuario');
    const routeIdSpecial = await ensureSpecialRoute(supabase, user.id, store.store_id, localDay(new Date()));

    const db = await getDb();
    const existing = await resolveToday(db, user.id);
    const perms = await requestPermissions();
    if (!perms.foreground) { setGpsState('error'); throw new Error('sin permiso de ubicacion'); }
    // Fix rápido (Balanced) en cada reporte suelto: dentro de una tienda el watch de alta
    // precisión puede no dar lectura nunca, y el reporte quedaba trabado en "GPS requerido".
    const pos = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 3000, null,
    );
    const lat = pos?.coords.latitude ?? null, lng = pos?.coords.longitude ?? null;
    if (existing.state !== 'ACTIVE') {
      // Un servicio de fondo sobrante (ruta de ayer sin cerrar o version anterior) seguiria
      // generando pings a nombre de esta jornada suelta, que no debe tener GPS de fondo.
      await stopBackground().catch(() => {});
      await ssStart(db, { userId: user.id, routeId: routeIdSpecial, startLat: lat, startLng: lng, appVersion: APP_VERSION, otaId: OTA_ID, adhoc: true });
      setSessionActive(true);
      setSessionEnded(false);
    }

    if (lat != null && lng != null) setCurrentLocation({ lat, lng });
    setGpsState(lat != null ? 'found' : 'searching');
    stopWatchRef.current?.();
    stopWatchRef.current = await startTracking(({ lat: a, lng: b }) => {
      setCurrentLocation({ lat: a, lng: b });
      setGpsState('found');
    }, { background: false });
    flushNow();
  }

  /**
   * Apaga el GPS del reporte suelto al salir de su pantalla. Solo si la jornada activa
   * ES la suelta: en una ruta normal ese seguimiento lo necesita el check-in.
   */
  function stopAdhocGps() {
    (async () => {
      if (!user) return;
      const db = await getDb();
      const { state, session } = await resolveToday(db, user.id);
      if (state !== 'ACTIVE' || !(await isAdhocSession(db, session?.session_id))) return;
      stopWatchRef.current?.();
      stopWatchRef.current = null;
      setGpsState('idle');
      setCurrentLocation(null);
    })().catch(() => {});
  }

  async function recordVisit(
    storeId: string,
    record: VisitRecord,
    competitionReport?: CompetitionReportRecord,
  ) {
    const db = await getDb();
    const { session } = await resolveToday(db, user?.id ?? '');

    // SQLite PRIMERO, UI después: la pantalla nunca debe mostrar como completado
    // algo que no está guardado en disco. Si este insert falla, el punto queda
    // 'pending' (la verdad) en vez de un falso completado que se revierte al recargar.
    await insertVisit(db, {
      visit_id: record.visit_id,
      session_id: session?.session_id ?? null,
      store_id: record.store_id,
      user_id: user?.id ?? 'unknown',
      check_in_time: record.check_in_time,
      lat: record.check_in_location?.lat ?? null,
      lng: record.check_in_location?.lng ?? null,
      photo_uri: JSON.stringify(record.photo_uris),
      observations: record.observations ?? null,
      status: record.status,
      anomaly_type:
        record.status === 'anomaly' && record.anomaly_type
          ? JSON.stringify(record.anomaly_type)
          : null,
      skip_reason: record.status === 'skipped' ? record.skip_reason : null,
      last_restock_date: record.last_restock_date,
      supervisor_present_user_id: record.supervisor_present_user_id,
      started_at: record.started_at,
      synced: 0,
    });

    // Los vinculos van despues de la visita, igual que en el sync remoto: sin
    // visita en disco no hay a que colgarlos. En try/catch porque un fallo aca
    // no debe perder la visita, que es el dato critico.
    try {
      await insertAnomalyProducts(db, record.visit_id, record.anomaly_products ?? {});
    } catch (e) {
      console.warn('[visit] anomaly products insert FAIL:', (e as { message?: string })?.message ?? e);
    }

    if (record.last_restock_date && record.restock_products.length > 0) {
      try {
        await insertRestockProducts(db, record.visit_id, record.restock_products);
      } catch (e) {
        console.warn('[visit] restock products insert FAIL:', (e as { message?: string })?.message ?? e);
      }
    }

    // Ya está en disco: ahora sí, reflejar en la ruta.
    setRouteItems((prev) =>
      prev.map((item) =>
        item.store.store_id === storeId
          ? { ...item, status: record.status as StoreStatus, visit: record }
          : item,
      ),
    );

    // Reporte de competencia opcional: misma tienda, misma operación.
    // Va en try/catch: si algo falla aquí, la visita YA quedó guardada y la
    // pantalla debe cerrar igual (antes una excepción aquí dejaba el registro
    // abierto sin volver al menú).
    if (competitionReport) {
      try {
        await insertCompetitionReport(db, {
          report_id: competitionReport.report_id,
          session_id: session?.session_id ?? null,
          visit_id: record.visit_id,
          store_id: storeId,
          user_id: user?.id ?? 'unknown',
          brand_id: competitionReport.brand_id,
          activation_type: competitionReport.activation_type,
          photo_uris: competitionReport.photo_uris,
          notes: competitionReport.notes,
          created_at: new Date().toISOString(),
          synced: 0,
        });
      } catch (e) {
        console.warn('[visit] competition insert FAIL:', (e as { message?: string })?.message ?? e);
      }
    }

    // Conteo y sync en segundo plano: no se esperan para no bloquear el cierre.
    refreshCount().catch(() => {});
    flushNow();
  }

  /**
   * Pide un fix nuevo: nunca usa currentLocation, que puede ser viejo. Nunca lanza:
   * { ok: false } si no llego el fix a tiempo o la captura no quedo guardada en el telefono.
   */
  async function captureStoreGps(storeId: string): Promise<{ ok: boolean; coords?: LatLng }> {
    if (!user) return { ok: false };
    try {
      const db = await getDb();
      const coords = await captureWithFreshFix(
        db, { storeId, userId: user.id },
        () => Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      );
      if (!coords) return { ok: false };
      const { lat, lng } = coords;
      setRouteItems((prev) =>
        prev.map((item) =>
          item.store.store_id === storeId
            ? { ...item, store: { ...item.store, master_lat: lat, master_lng: lng } }
            : item,
        ),
      );
      // La captura ya esta en cola: si falla la copia de la ruta, latestLocalCapture la cubre.
      updateSnapshotStoreGps(db, user.id, storeId, lat, lng)
        .catch((e) => console.warn('[route] no se pudo actualizar la copia de la ruta:', (e as { message?: string })?.message ?? e));
      refreshCount().catch(() => {});
      flushNow();
      return { ok: true, coords };
    } catch (e) {
      console.warn('[route] captura de GPS FAIL:', (e as { message?: string })?.message ?? e);
      return { ok: false };
    }
  }

  function setRouteMode(mode: 'normal' | 'special') {
    setRouteModeState(mode);
    // 'special' = ruta personalizable: arranca vacía y se arma a mano.
    // 'normal' = restaura la ruta configurada (mock).
    if (mode === 'special') {
      setRouteItems([]);
    } else {
      loadRoute();
    }
  }

  function addStoreToRoute(store: Store) {
    setRouteItems((prev) => {
      if (prev.some((item) => item.store.store_id === store.store_id)) return prev;
      return [...prev, { store, order: prev.length + 1, status: 'pending' as const }];
    });
  }

  function removeStoreFromRoute(storeId: string) {
    setRouteItems((prev) =>
      prev
        .filter((item) => item.store.store_id !== storeId)
        .map((item, index) => ({ ...item, order: index + 1 })),
    );
  }

  const completedCount = routeItems.filter((i) => i.status !== 'pending').length;
  const totalCount = routeItems.length;

  return (
    <RouteContext.Provider
      value={{
        routeItems,
        routeLoading,
        routeError,
        routeDate,
        routeFromCache,
        reloadRoute: loadRoute,
        sessionActive,
        sessionEnded,
        sessionResolved,
        gpsState,
        currentLocation,
        completedCount,
        totalCount,
        routeMode,
        setRouteMode,
        addStoreToRoute,
        removeStoreFromRoute,
        startSession,
        endSession,
        startAdhocReport,
        stopAdhocGps,
        recordVisit,
        captureStoreGps,
      }}
    >
      {children}
    </RouteContext.Provider>
  );
}

export function useRouteCtx(): RouteContextValue {
  const ctx = useContext(RouteContext);
  if (!ctx) throw new Error('useRouteCtx must be used inside RouteProvider');
  return ctx;
}
