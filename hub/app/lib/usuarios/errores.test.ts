import test from "node:test";
import assert from "node:assert/strict";
import { errorHumano, codigoDeError } from "./errores";

test("codigoDeError extrae el codigo conocido o null", () => {
  assert.equal(codigoDeError("ultimo_admin"), "ultimo_admin");
  assert.equal(codigoDeError("P0001: tiene_negocios_abiertos"), "tiene_negocios_abiertos");
  assert.equal(codigoDeError('{"code":"P0001","message":"permisos_incoherentes"}'), "permisos_incoherentes");
  assert.equal(codigoDeError("no_ultimo_admin_x"), null);
  assert.equal(codigoDeError("relation public.x does not exist"), null);
  assert.equal(codigoDeError(""), null);
});

test("textos nuevos de las rutas", () => {
  assert.equal(errorHumano("permisos_incoherentes"), "El tipo de cuenta y las áreas no coinciden. Revisa la ficha.");
  assert.equal(errorHumano("datos_invalidos"), "Revisa los datos del formulario.");
  assert.equal(errorHumano("estado_inconsistente"), "El acceso quedó en un estado inconsistente. Avísale a soporte.");
  assert.equal(errorHumano("limpieza_fallo"), "No se pudo completar el alta. Avísale a soporte.");
});

const GENERICO = "No se pudo guardar. Intenta de nuevo.";

test("textos de la RPC", () => {
  assert.equal(errorHumano("ultimo_admin"), "Tiene que quedar al menos un administrador activo.");
  assert.equal(errorHumano("no_te_quites_admin"), "No puedes quitarte el acceso de administrador ni desactivar tu propia cuenta.");
  assert.equal(errorHumano("miembro_sin_areas"), "Un miembro necesita al menos un área. Si no debe entrar, desactiva la cuenta.");
  assert.equal(errorHumano("tiene_negocios_abiertos"), "Tiene negocios abiertos. Reasígnalos antes de guardar.");
  assert.equal(errorHumano("correo_existe"), "Ya existe una cuenta con ese correo.");
  assert.equal(errorHumano("solo_admin"), "Solo un administrador puede hacer esto.");
});

test("codigos adicionales", () => {
  assert.equal(errorHumano("usuario_no_existe"), "Ese usuario ya no existe.");
  assert.equal(errorHumano("destino_sin_ventas"), "Elige a alguien con Ventas en Edición o un administrador.");
  assert.equal(errorHumano("dueno_sin_cliente"), "La persona elegida no tiene asignado el cliente de alguno de esos negocios.");
  assert.equal(errorHumano("etapa_archivada"), "Esa etapa está archivada.");
  assert.equal(errorHumano("etapa_fija"), "Ganado y Perdido no se pueden archivar.");
  assert.equal(errorHumano("ultima_etapa_abierta"), "Tiene que quedar al menos una etapa abierta.");
  assert.equal(errorHumano("destino_requerido"), "Elige a qué etapa pasar los negocios abiertos.");
  assert.equal(errorHumano("destino_invalido"), "Esa etapa de destino no es válida.");
  assert.equal(errorHumano("orden_invalido"), "El pipeline cambió; se recargó el orden.");
  assert.equal(errorHumano("ban_fallo"), "No se pudo bloquear o desbloquear el acceso. Intenta de nuevo.");
});

test("encuentra el codigo dentro de un mensaje de Postgres", () => {
  assert.equal(errorHumano("P0001: ultimo_admin"), "Tiene que quedar al menos un administrador activo.");
  assert.equal(errorHumano('{"code":"P0001","message":"correo_existe"}'), "Ya existe una cuenta con ese correo.");
});

test("no confunde subcadenas: palabra completa", () => {
  assert.equal(errorHumano("no_ultimo_admin_x"), GENERICO);
});

test("desconocido, deadlock y vacio dan el generico", () => {
  assert.equal(errorHumano("deadlock detected"), GENERICO);
  assert.equal(errorHumano("loquesea"), GENERICO);
  assert.equal(errorHumano(""), GENERICO);
});
