import { restablecerPassword } from "@/app/lib/usuarios/flujos";
import { contexto, noAutenticado, responder } from "@/app/lib/usuarios/servidor";

// POST /api/usuarios/[id]/contrasena — nueva temporal. Devuelve { password } (spec §6.1).
export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const ctx = await contexto();
    if (!ctx) return noAutenticado();
    return responder(await restablecerPassword(ctx.deps, params.id));
  } catch {
    return responder({ status: 500, json: { error: "error_interno" } });
  }
}
