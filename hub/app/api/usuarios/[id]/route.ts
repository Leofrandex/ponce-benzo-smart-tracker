import { actualizarUsuario, esUuid } from "@/app/lib/usuarios/flujos";
import { contexto, leerJson, noAutenticado, responder } from "@/app/lib/usuarios/servidor";

// PATCH /api/usuarios/[id] — permisos y estado (spec §6.1). Si cambió active, ban en Auth.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const ctx = await contexto();
    if (!ctx) return noAutenticado();
    const body = await leerJson(req);

    // active actual del usuario, leído con la clave de servicio solo después de comprobar admin.
    let activoAntes = false;
    if ((await ctx.deps.isAdmin()) && esUuid(params.id)) {
      const { data, error } = await ctx.admin().from("users").select("active").eq("id", params.id).maybeSingle();
      if (error) return responder({ status: 500, json: { error: "error_interno" } });
      if (!data) return responder({ status: 400, json: { error: "usuario_no_existe" } });
      activoAntes = data.active === true;
    }

    return responder(await actualizarUsuario(ctx.deps, params.id, body, activoAntes));
  } catch {
    return responder({ status: 500, json: { error: "error_interno" } });
  }
}
