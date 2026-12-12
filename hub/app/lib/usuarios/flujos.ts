// Lógica de las rutas /api/usuarios con dependencias inyectadas (se prueba sin red).
// No importa next/headers ni server-only: lo arman las rutas.
// Regla: la contraseña solo sale en la respuesta exitosa que la genera; nunca en
// errores ni en console.
import type { AccountType, Nivel } from "../permissions";
import { generarPassword } from "./password";
import { validarAlta } from "./validar";
import { normalizar, type FichaState } from "./fichaRules";
import { codigoDeError } from "./errores";

export interface ProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: "admin" | "vendedor" | "merchandiser";
  account_type: AccountType;
  perm_cartera: Nivel;
  perm_ventas: Nivel;
  perm_trade: Nivel;
  can_report_adhoc: boolean;
  active: boolean;
  is_supervisor: boolean;
  supervisor_id: null;
}

export interface Deps {
  isAdmin(): Promise<boolean>;
  createAuthUser(email: string, password: string): Promise<{ id: string } | { error: "correo_existe" | string }>;
  deleteAuthUser(id: string): Promise<void>;
  insertProfile(row: ProfileRow): Promise<void>;
  setPermissions(args: FichaState & { user_id: string }): Promise<{ error?: string }>;
  setBan(id: string, banned: boolean): Promise<{ error?: string }>;
  setPassword(id: string, pw: string): Promise<{ error?: string }>;
}

export interface Respuesta {
  status: number;
  json: unknown;
}

const TIPOS: readonly AccountType[] = ["administrador", "miembro", "mercaderista"];
const NIVELES: readonly Nivel[] = ["ninguno", "lectura", "edicion"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esUuid = (s: string) => UUID.test(s);
const ROL: Record<AccountType, ProfileRow["role"]> = {
  administrador: "admin",
  miembro: "vendedor",
  mercaderista: "merchandiser",
};

const STATUS: Record<string, number> = {
  solo_admin: 403,
  correo_existe: 409,
  ultimo_admin: 409,
  tiene_negocios_abiertos: 409,
  no_te_quites_admin: 400,
  permisos_incoherentes: 400,
  miembro_sin_areas: 400,
  usuario_no_existe: 400,
  datos_invalidos: 400,
};

const err = (code: string, status = STATUS[code] ?? 500): Respuesta => ({ status, json: { error: code } });
const NO_ADMIN = err("solo_admin");
const INVALIDO = err("datos_invalidos");

// Mensaje de Supabase/PostgREST → código conocido; nunca el mensaje crudo.
function deError(msg: string | undefined): Respuesta {
  const c = codigoDeError(msg ?? "");
  return c ? err(c) : err("error_interno", 500);
}

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const esTipo = (v: unknown): v is AccountType => TIPOS.includes(v as AccountType);
const esNivel = (v: unknown): v is Nivel => NIVELES.includes(v as Nivel);

// Lee los campos de permisos del cuerpo. `active` lo pone quien llama.
// idsObligatorio: en PATCH, omitir client_ids reemplazaría la cartera de un miembro por [].
function leerFicha(b: Obj, active: unknown, idsObligatorio: boolean): FichaState | null {
  if (idsObligatorio && b.client_ids === undefined) return null;
  const ids = b.client_ids ?? [];
  if (
    !esTipo(b.account_type) ||
    !esNivel(b.perm_cartera) || !esNivel(b.perm_ventas) || !esNivel(b.perm_trade) ||
    typeof b.can_report_adhoc !== "boolean" ||
    typeof active !== "boolean" ||
    !Array.isArray(ids) || !ids.every((x) => typeof x === "string" && UUID.test(x))
  ) return null;
  return normalizar({
    account_type: b.account_type,
    cartera: b.perm_cartera,
    ventas: b.perm_ventas,
    trade: b.perm_trade,
    can_report_adhoc: b.can_report_adhoc,
    active,
    client_ids: ids as string[],
  });
}

const sinAreas = (f: FichaState) =>
  f.account_type === "miembro" && f.cartera === "ninguno" && f.ventas === "ninguno" && f.trade === "ninguno";

export async function crearUsuario(d: Deps, body: unknown): Promise<Respuesta> {
  if (!(await d.isAdmin())) return NO_ADMIN;

  if (!esObj(body) || typeof body.full_name !== "string" || typeof body.email !== "string") return INVALIDO;
  const full_name = body.full_name.trim();
  const email = body.email.trim().toLowerCase();
  const campos = validarAlta({ full_name, email });
  if (campos.full_name || campos.email) return { status: 400, json: { error: "datos_invalidos", campos } };
  const ficha = leerFicha(body, true, false);
  if (!ficha) return INVALIDO;
  if (sinAreas(ficha)) return err("miembro_sin_areas");

  const password = generarPassword();
  const creado = await d.createAuthUser(email, password);
  if ("error" in creado) return creado.error === "correo_existe" ? err("correo_existe") : deError(creado.error);
  const user_id = creado.id;

  // Desde aquí, cualquier falla intenta borrar el usuario de Auth (la fila de
  // public.users cae por ON DELETE CASCADE). Si ese borrado falla, la respuesta
  // es limpieza_fallo: puede quedar un huérfano y hay que avisar.
  let fallo: Respuesta | null = null;
  try {
    await d.insertProfile({
      id: user_id,
      full_name,
      email,
      role: ROL[ficha.account_type],
      account_type: ficha.account_type,
      perm_cartera: ficha.cartera,
      perm_ventas: ficha.ventas,
      perm_trade: ficha.trade,
      can_report_adhoc: ficha.can_report_adhoc,
      active: true,
      is_supervisor: false,
      supervisor_id: null,
    });
    const r = await d.setPermissions({ ...ficha, user_id });
    if (r.error) fallo = deError(r.error);
  } catch {
    fallo = err("error_interno", 500);
  }
  if (fallo) {
    try {
      await d.deleteAuthUser(user_id);
    } catch {
      // Quedó un usuario en Auth (y quizá su fila): se avisa con un código propio
      // y la causa original, sin mensajes crudos.
      return { status: 500, json: { error: "limpieza_fallo", causa: (fallo.json as { error: string }).error } };
    }
    return fallo;
  }

  return { status: 200, json: { user_id, password } };
}

export async function actualizarUsuario(d: Deps, id: string, body: unknown, activoAntes: boolean): Promise<Respuesta> {
  if (!(await d.isAdmin())) return NO_ADMIN;
  if (!UUID.test(id) || !esObj(body)) return INVALIDO;
  const ficha = leerFicha(body, body.active, true);
  if (!ficha) return INVALIDO;

  const r = await d.setPermissions({ ...ficha, user_id: id });
  if (r.error) return deError(r.error);

  // El ban va siempre (es idempotente): si una vez quedó a medias (caída entre la
  // RPC y el ban), el reintento repara Auth aunque active ya no cambie.
  const ban = await d.setBan(id, !ficha.active);
  if (ban.error) {
    if (ficha.active === activoAntes) return err("ban_fallo", 500);
    // La base y Auth no pueden quedar distintas: se devuelve active a como estaba.
    const rev = await d.setPermissions({ ...ficha, active: activoAntes, user_id: id });
    return err(rev.error ? "estado_inconsistente" : "ban_fallo", 500);
  }
  return { status: 200, json: { ok: true } };
}

export async function restablecerPassword(d: Deps, id: string): Promise<Respuesta> {
  if (!(await d.isAdmin())) return NO_ADMIN;
  if (!UUID.test(id)) return INVALIDO;
  const password = generarPassword();
  const r = await d.setPassword(id, password);
  if (r.error) return deError(r.error);
  return { status: 200, json: { password } };
}
