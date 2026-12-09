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
  sin_permiso: "No tienes permiso para modificar este negocio.",
  etapa_no_existe: "Esa etapa ya no existe; se recargó el pipeline.",
  etapa_archivada: "Esa etapa está archivada.",
  etapa_fija: "Ganado y Perdido no se pueden archivar.",
  ultima_etapa_abierta: "Tiene que quedar al menos una etapa abierta.",
  destino_requerido: "Elige a qué etapa pasar los negocios abiertos.",
  destino_invalido: "Esa etapa de destino no es válida.",
  orden_invalido: "El pipeline cambió; se recargó el orden.",
  ban_fallo: "No se pudo bloquear o desbloquear el acceso. Intenta de nuevo.",
  permisos_incoherentes: "El tipo de cuenta y las áreas no coinciden. Revisa la ficha.",
  datos_invalidos: "Revisa los datos del formulario.",
  estado_inconsistente: "El acceso quedó en un estado inconsistente. Avísale a soporte.",
  limpieza_fallo: "No se pudo completar el alta. Avísale a soporte.",
};

// Devuelve el código conocido que aparece como palabra completa en el mensaje
// (código solo o mensaje de Postgres/PostgREST), o null si no hay ninguno.
export function codigoDeError(msg: string): string | null {
  const palabras = String(msg ?? "").match(/[A-Za-z0-9_]+/g) ?? [];
  for (const p of palabras) if (Object.hasOwn(TEXTOS, p)) return p;
  return null;
}

export function errorHumano(code: string): string {
  const c = codigoDeError(code);
  return c ? TEXTOS[c] : GENERICO;
}
