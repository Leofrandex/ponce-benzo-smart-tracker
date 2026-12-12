import type { User } from '../types';

export type HoyVista = 'selector' | 'ruta' | 'cargando';
type Jornada = 'NONE' | 'ACTIVE' | 'ENDED';

// can_report_adhoc manda; si la columna aun no existe (migracion sin aplicar),
// se cae al criterio anterior: supervisor o cuenta maestra 'colaborador'.
export function puedeSuelto(
  u: Partial<Pick<User, 'can_report_adhoc' | 'is_supervisor' | 'role'>> | null,
): boolean {
  if (!u) return false;
  return u.can_report_adhoc ?? (Boolean(u.is_supervisor) || u.role === 'colaborador');
}

// `listo` = la jornada y la ruta de hoy ya se leyeron. Mientras no lo esten, quien
// tiene reporte suelto ve 'cargando' (pantalla en blanco) para no parpadear el selector.
export function vistaInicial(args: { suelto: boolean; jornada: Jornada; listo?: boolean }): HoyVista {
  if (!args.suelto) return 'ruta';
  if (args.listo === false) return 'cargando';
  return args.jornada === 'ACTIVE' ? 'ruta' : 'selector';
}

export function tarjetaRuta(
  args: { totalParadas: number; visitadas: number; jornada: Jornada },
): { habilitada: boolean; texto: string } {
  if (args.totalParadas === 0) return { habilitada: false, texto: 'Sin ruta asignada hoy' };
  const base = `${args.visitadas} de ${args.totalParadas} visitas`;
  return { habilitada: true, texto: args.jornada === 'ACTIVE' ? `${base} · en curso` : base };
}
