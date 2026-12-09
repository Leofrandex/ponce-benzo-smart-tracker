import "server-only";
import { NextResponse } from "next/server";
import { createServerSupabase } from "../supabase/server";
import { createAdminSupabase } from "../supabase/admin";
import type { Deps, Respuesta } from "./flujos";

// Arma las Deps reales de flujos.ts para las rutas /api/usuarios.
// - isAdmin y setPermissions usan el JWT de quien llama (changed_by correcto).
// - Lo demás usa la clave de servicio, y solo después de comprobar admin.
// Nunca se registra ni se devuelve un mensaje crudo ni la contraseña.

export function responder(r: Respuesta) {
  return NextResponse.json(r.json, { status: r.status, headers: { "Cache-Control": "no-store" } });
}

export async function leerJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

// null = sin sesión (la ruta responde 401). Si no, las Deps y el cliente de servicio.
export async function contexto() {
  const sb = createServerSupabase();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;

  let adminMemo: Promise<boolean> | null = null;
  let svc: ReturnType<typeof createAdminSupabase> | null = null;
  const admin = () => (svc ??= createAdminSupabase());

  const deps: Deps = {
    isAdmin() {
      adminMemo ??= Promise.resolve(sb.rpc("fn_is_account_admin")).then(
        ({ data, error }) => !error && data === true,
        () => false,
      );
      return adminMemo;
    },

    async createAuthUser(email, password) {
      try {
        const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true });
        if (error || !data.user) {
          const existe = error?.code === "email_exists" || /already (been )?registered/i.test(error?.message ?? "");
          return { error: existe ? "correo_existe" : "error_interno" };
        }
        return { id: data.user.id };
      } catch {
        return { error: "error_interno" };
      }
    },

    async deleteAuthUser(id) {
      const { error } = await admin().auth.admin.deleteUser(id);
      if (error) throw new Error("limpieza_fallo");
    },

    async insertProfile(row) {
      const { error } = await admin().from("users").insert(row);
      if (error) throw new Error(error.code || "insert_users");
    },

    async setPermissions(a) {
      try {
        const { error } = await sb.rpc("admin_set_user_permissions", {
          p_user_id: a.user_id,
          p_account_type: a.account_type,
          p_cartera: a.cartera,
          p_ventas: a.ventas,
          p_trade: a.trade,
          p_can_report_adhoc: a.can_report_adhoc,
          p_active: a.active,
          p_client_ids: a.account_type === "miembro" ? a.client_ids : null,
        });
        return error ? { error: error.message } : {};
      } catch {
        return { error: "error_interno" };
      }
    },

    async setBan(id, banned) {
      try {
        const { error } = await admin().auth.admin.updateUserById(id, { ban_duration: banned ? "876000h" : "none" });
        return error ? { error: "ban_fallo" } : {};
      } catch {
        return { error: "ban_fallo" };
      }
    },

    async setPassword(id, pw) {
      try {
        const { error } = await admin().auth.admin.updateUserById(id, { password: pw });
        if (!error) return {};
        return { error: error.status === 404 ? "usuario_no_existe" : "error_interno" };
      } catch {
        return { error: "error_interno" };
      }
    },
  };

  return { deps, admin };
}

// Función (no constante): un Response no se puede reusar entre peticiones.
export const noAutenticado = () => responder({ status: 401, json: { error: "no_autenticado" } });
