export function validarAlta(i: { full_name: string; email: string }): { full_name?: string; email?: string } {
  const e: { full_name?: string; email?: string } = {};
  if (!i.full_name.trim()) e.full_name = "Escribe el nombre.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email.trim())) e.email = "Escribe un correo válido.";
  return e;
}

export function validarNuevaPassword(a: string, b: string): string | null {
  if (a.length < 8) return "Mínimo 8 caracteres.";
  if (a !== b) return "No coinciden.";
  return null;
}
