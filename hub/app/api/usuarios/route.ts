import { crearUsuario } from "@/app/lib/usuarios/flujos";
import { contexto, leerJson, noAutenticado, responder } from "@/app/lib/usuarios/servidor";

// POST /api/usuarios — alta. Devuelve { user_id, password } (spec §6.1).
export async function POST(req: Request) {
  try {
    const ctx = await contexto();
    if (!ctx) return noAutenticado();
    return responder(await crearUsuario(ctx.deps, await leerJson(req)));
  } catch {
    return responder({ status: 500, json: { error: "error_interno" } });
  }
}
