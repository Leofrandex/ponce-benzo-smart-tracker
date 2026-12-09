import { test } from 'node:test';
import assert from 'node:assert/strict';
import { puedeSuelto, vistaInicial, tarjetaRuta } from './hoyState';

test('puedeSuelto: can_report_adhoc true -> true', () => {
  assert.equal(puedeSuelto({ can_report_adhoc: true, is_supervisor: false, role: 'merchandiser' }), true);
});

test('puedeSuelto: can_report_adhoc false manda aunque sea supervisor', () => {
  assert.equal(puedeSuelto({ can_report_adhoc: false, is_supervisor: true, role: 'colaborador' }), false);
});

test('puedeSuelto: sin can_report_adhoc, colaborador -> true (respaldo)', () => {
  assert.equal(puedeSuelto({ role: 'colaborador' }), true);
});

test('puedeSuelto: sin can_report_adhoc, supervisor -> true (respaldo)', () => {
  assert.equal(puedeSuelto({ is_supervisor: true, role: 'merchandiser' }), true);
});

test('puedeSuelto: sin can_report_adhoc, mercaderista normal -> false', () => {
  assert.equal(puedeSuelto({ is_supervisor: false, role: 'merchandiser' }), false);
});

test('puedeSuelto: sin usuario -> false', () => {
  assert.equal(puedeSuelto(null), false);
});

test('vistaInicial: sin suelto -> ruta', () => {
  assert.equal(vistaInicial({ suelto: false, jornada: 'NONE' }), 'ruta');
});

test('vistaInicial: suelto con jornada ACTIVE -> ruta', () => {
  assert.equal(vistaInicial({ suelto: true, jornada: 'ACTIVE' }), 'ruta');
});

test('vistaInicial: suelto con jornada NONE -> selector', () => {
  assert.equal(vistaInicial({ suelto: true, jornada: 'NONE' }), 'selector');
});

test('vistaInicial: suelto con jornada ENDED -> selector', () => {
  assert.equal(vistaInicial({ suelto: true, jornada: 'ENDED' }), 'selector');
});

test('tarjetaRuta: sin paradas -> deshabilitada', () => {
  assert.deepEqual(tarjetaRuta({ totalParadas: 0, visitadas: 0, jornada: 'NONE' }),
    { habilitada: false, texto: 'Sin ruta asignada hoy' });
});

test('tarjetaRuta: 3 de 8 en curso', () => {
  assert.deepEqual(tarjetaRuta({ totalParadas: 8, visitadas: 3, jornada: 'ACTIVE' }),
    { habilitada: true, texto: '3 de 8 visitas · en curso' });
});

test('tarjetaRuta: sin jornada activa no lleva sufijo', () => {
  assert.deepEqual(tarjetaRuta({ totalParadas: 8, visitadas: 0, jornada: 'NONE' }),
    { habilitada: true, texto: '0 de 8 visitas' });
});

test('mercaderista sin suelto y sin ruta hoy: vista ruta, nunca selector', () => {
  const suelto = puedeSuelto({ can_report_adhoc: false });
  assert.equal(vistaInicial({ suelto, jornada: 'NONE' }), 'ruta');
});

test('vistaInicial: suelto y aun no listo -> cargando (sin parpadeo del selector)', () => {
  assert.equal(vistaInicial({ suelto: true, jornada: 'NONE', listo: false }), 'cargando');
});

test('vistaInicial: sin suelto no espera: ruta aunque no este listo', () => {
  assert.equal(vistaInicial({ suelto: false, jornada: 'NONE', listo: false }), 'ruta');
});

test('vistaInicial: suelto y listo con jornada ACTIVE -> ruta', () => {
  assert.equal(vistaInicial({ suelto: true, jornada: 'ACTIVE', listo: true }), 'ruta');
});
