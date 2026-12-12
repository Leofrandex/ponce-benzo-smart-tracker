"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  DIAS_SEMANA, MESES_LARGOS, enRango, formatFecha, fueraDeLimite, hoyLocal, isoDe, limitar, mesDe, mesMatriz,
  moverFoco, sumarMeses,
} from "@/app/lib/ui/calendario";

// Grilla de un mes (patrón "date grid" de WAI-ARIA): una sola parada de Tab,
// flechas / PageUp / PageDown / Home / End mueven el foco, Enter o Espacio eligen.
export function CalendarioMes({ inicial, seleccion, min, max, onElegir, autoFocus = false, ayuda }: {
  inicial: string;
  seleccion: { desde?: string; hasta?: string };
  min?: string;
  max?: string;
  onElegir: (iso: string) => void;
  autoFocus?: boolean;
  ayuda?: string;
}) {
  const [foco, setFoco] = useState(inicial);
  const [vista, setVista] = useState(() => mesDe(inicial));
  const gridRef = useRef<HTMLDivElement>(null);
  // Solo se mueve el foco del DOM cuando lo pidió el teclado (o al abrir con autoFocus).
  const porTeclado = useRef(autoFocus);
  const hoy = hoyLocal();

  useEffect(() => {
    if (!porTeclado.current) return;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-iso="${foco}"]`)?.focus();
  }, [foco, vista]);

  function mover(nuevo: string) {
    porTeclado.current = true;
    setFoco(nuevo);
    setVista(mesDe(nuevo));
  }

  function cambiarMes(n: number) {
    porTeclado.current = false;
    setVista(mesDe(sumarMeses(isoDe(vista.y, vista.m0, 1), n)));
  }

  function onKey(e: KeyboardEvent) {
    const sig = moverFoco(foco, e.key);
    if (sig) { e.preventDefault(); mover(limitar(sig, min, max)); return; }
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!fueraDeLimite(foco, min, max)) onElegir(foco);
    }
  }

  const fv = mesDe(foco);
  const tabIso = fv.y === vista.y && fv.m0 === vista.m0 ? foco : isoDe(vista.y, vista.m0, 1);
  const titulo = `${MESES_LARGOS[vista.m0]} ${vista.y}`;

  return (
    <div style={{ width: "252px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
        <button type="button" className="cal-nav" aria-label="Mes anterior" onClick={() => cambiarMes(-1)}><ChevronLeft size={15} /></button>
        <span aria-live="polite" style={{ fontSize: "var(--text-sm)", fontWeight: 600, color: "var(--text-primary)" }}>{titulo}</span>
        <button type="button" className="cal-nav" aria-label="Mes siguiente" onClick={() => cambiarMes(1)}><ChevronRight size={15} /></button>
      </div>
      <div role="grid" ref={gridRef} aria-label={titulo} onKeyDown={onKey}>
        <div role="row" className="cal-fila">
          {DIAS_SEMANA.map((d, i) => <span key={i} role="columnheader" className="cal-dow">{d}</span>)}
        </div>
        {mesMatriz(vista.y, vista.m0).map((semana, i) => (
          <div key={i} role="row" className="cal-fila">
            {semana.map((d, j) => {
              if (d === null) return <span key={`v${j}`} role="gridcell" />;
              const borde = d === seleccion.desde || d === seleccion.hasta;
              const dentro = enRango(d, seleccion.desde, seleccion.hasta);
              return (
                <span key={d} role="gridcell" aria-selected={borde || dentro}>
                  <button type="button" data-iso={d} tabIndex={d === tabIso ? 0 : -1}
                    disabled={fueraDeLimite(d, min, max)} aria-label={formatFecha(d)} aria-current={d === hoy ? "date" : undefined}
                    className={`cal-dia${borde ? " sel" : ""}${dentro ? " rango" : ""}${d === hoy ? " hoy" : ""}`}
                    onClick={() => { setFoco(d); onElegir(d); }}>
                    {Number(d.slice(8))}
                  </button>
                </span>
              );
            })}
          </div>
        ))}
      </div>
      {ayuda && <p className="cal-ayuda">{ayuda}</p>}
    </div>
  );
}
