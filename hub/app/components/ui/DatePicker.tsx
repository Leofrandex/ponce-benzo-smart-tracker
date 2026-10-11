"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Calendar } from "lucide-react";
import { formatFecha, hoyLocal, limitar } from "@/app/lib/ui/calendario";
import { CalendarioMes } from "./CalendarioMes";

const LABEL: CSSProperties = { fontSize: "var(--text-2xs)", color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px", marginBottom: "4px" };
const BASE: CSSProperties = { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", width: "100%", fontFamily: "inherit", cursor: "pointer", textAlign: "left" };
const VARIANTES: Record<"filtro" | "form" | "chip", CSSProperties> = {
  // Igual que el disparador de <Select> para que los filtros queden alineados.
  filtro: { padding: "8px 12px", height: "37px", boxSizing: "border-box", fontSize: "var(--text-sm)", fontWeight: 500, background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)" },
  form: {},
  chip: { padding: "4px 8px", fontSize: 12, background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: 6, width: "auto" },
};
const ALTO_POPOVER = 340;

// Campo de fecha con el calendario del hub. Valor 'YYYY-MM-DD' o "" (sin fecha),
// el mismo contrato que tenía el <input type="date"> que reemplaza.
export function DatePicker({
  value, onChange, label, id, ariaLabel, min, max, placeholder = "Elegir fecha", clearable = false, disabled = false, variant = "filtro",
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  id?: string;
  ariaLabel?: string;
  min?: string;
  max?: string;
  placeholder?: string;
  clearable?: boolean;
  disabled?: boolean;
  variant?: "filtro" | "form" | "chip";
}) {
  const [open, setOpen] = useState(false);
  const [arriba, setArriba] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();
  const autoId = useId();
  const triggerId = id ?? `${autoId}-trigger`;
  const labelId = `${autoId}-label`;

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function abrir() {
    // Cerca del borde inferior (p. ej. al final de un modal) abre hacia arriba.
    const r = triggerRef.current?.getBoundingClientRect();
    setArriba(!!r && r.bottom + ALTO_POPOVER > window.innerHeight && r.top > ALTO_POPOVER);
    setOpen(true);
  }
  function cerrar(devolverFoco: boolean) {
    setOpen(false);
    if (devolverFoco) triggerRef.current?.focus();
  }
  function elegir(v: string) {
    onChange(v);
    cerrar(true);
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === "Escape" && open) { e.preventDefault(); e.stopPropagation(); cerrar(true); }
  }

  const desplazado = arriba ? 4 : -4;
  return (
    <div ref={rootRef} onKeyDown={onKey} style={{ position: "relative", minWidth: variant === "filtro" ? "140px" : undefined }}>
      {label && <div id={labelId} style={LABEL}>{label}</div>}
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={ariaLabel ? `${ariaLabel}: ${value ? formatFecha(value) : "sin fecha"}` : undefined}
        aria-labelledby={!ariaLabel && label ? `${labelId} ${triggerId}` : undefined}
        className={variant === "form" ? "form-input focus-ring" : "focus-ring"}
        onClick={() => (open ? cerrar(false) : abrir())}
        style={{ ...BASE, ...VARIANTES[variant], opacity: disabled ? 0.5 : 1, cursor: disabled ? "not-allowed" : "pointer" }}
      >
        <span style={{ color: value ? "var(--text-primary)" : "var(--text-muted)", whiteSpace: "nowrap" }}>
          {value ? formatFecha(value) : placeholder}
        </span>
        <Calendar size={14} color="var(--text-muted)" aria-hidden style={{ flexShrink: 0 }} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label={label ?? ariaLabel ?? "Calendario"}
            initial={reduce ? false : { opacity: 0, scale: 0.96, y: desplazado }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.96, y: desplazado }}
            transition={{ duration: 0.16, ease: [0.4, 0, 0.2, 1] }}
            style={{
              position: "absolute", left: 0, zIndex: 300,
              ...(arriba ? { bottom: "calc(100% + 6px)", transformOrigin: "bottom left" } : { top: "calc(100% + 6px)", transformOrigin: "top left" }),
              background: "var(--bg-surface)", border: "1px solid var(--border)", borderRadius: "var(--radius-md)",
              padding: "12px", boxShadow: "0 10px 30px rgba(0, 32, 92, 0.15)",
            }}
          >
            <CalendarioMes inicial={limitar(value || hoyLocal(), min, max)} seleccion={{ desde: value, hasta: value }}
              min={min} max={max} onElegir={elegir} autoFocus />
            {clearable && value && (
              <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "8px" }}>
                <button type="button" className="filter-chip" onClick={() => elegir("")}>Limpiar</button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
