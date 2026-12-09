const GENERICO = "No se pudo guardar. Intenta de nuevo.";

const TEXTOS: Record<string, string> = {
  ultimo_admin: "Tiene que quedar al menos un administrador activo.",
  no_te_quites_admin: "No puedes quitarte el acceso de administrador ni desactivar tu propia cuenta.",
  miembro_sin_areas: "Un miembro necesita al menos un área. Si no debe entrar, desactiva la cuenta.",
  tiene_negocios_abiertos: "Tiene negocios abiertos. Reasígnalos antes de guardar.",
  correo_existe: "Ya existe una cuenta con ese correo.",
  solo_admin: "Solo un administrador puede hacer esto.",
  usuario_no_existe: "Ese usuario ya no existe.",
  destino_sin_ventas: "Elige a alguien con Ventas en Edición o un administrador.",
  dueno_sin_cliente: "La persona elegida no tiene asignado el cliente de alguno de esos negocios.",
  etapa_archivada: "Esa etapa está archivada.",
  etapa_fija: "Ganado y Perdido no se pueden archivar.",
  ultima_etapa_abierta: "Tiene que quedar al menos una etapa abierta.",
  destino_requerido: "Elige a qué etapa pasar los negocios abiertos.",
  destino_invalido: "Esa etapa de destino no es válida.",
  orden_invalido: "El pipeline cambió; se recargó el orden.",
  ban_fallo: "No se pudo bloquear o desbloquear el acceso. Intenta de nuevo.",
};

// Acepta el código solo o un mensaje de Postgres/PostgREST que lo contenga como palabra completa.
export function errorHumano(code: string): string {
  const palabras = String(code ?? "").match(/[A-Za-z0-9_]+/g) ?? [];
  for (const p of palabras) if (Object.hasOwn(TEXTOS, p)) return TEXTOS[p];
  return GENERICO;
}
