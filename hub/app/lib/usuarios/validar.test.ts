import test from "node:test";
import assert from "node:assert/strict";
import { validarAlta, validarNuevaPassword } from "./validar";

test("nombre vacio o solo espacios se rechaza", () => {
  assert.ok(validarAlta({ full_name: "", email: "a@b.co" }).full_name);
  assert.ok(validarAlta({ full_name: "   ", email: "a@b.co" }).full_name);
});

test("correo sin @ se rechaza", () => {
  assert.ok(validarAlta({ full_name: "Ana", email: "ana.correo.com" }).email);
  assert.ok(validarAlta({ full_name: "Ana", email: "" }).email);
  assert.ok(validarAlta({ full_name: "Ana", email: "ana@" }).email);
  assert.ok(validarAlta({ full_name: "Ana", email: "ana @x.com" }).email);
});

test("datos validos no dan errores", () => {
  assert.deepEqual(validarAlta({ full_name: "Ana Pérez", email: " ana@correo.com " }), {});
});

test("nueva contrasena: minimo 8 caracteres", () => {
  assert.equal(validarNuevaPassword("abc1234", "abc1234"), "Mínimo 8 caracteres.");
  assert.equal(validarNuevaPassword("", ""), "Mínimo 8 caracteres.");
});

test("nueva contrasena: deben coincidir", () => {
  assert.equal(validarNuevaPassword("abcd1234", "abcd1235"), "No coinciden.");
});

test("nueva contrasena valida da null", () => {
  assert.equal(validarNuevaPassword("abcd1234", "abcd1234"), null);
});
