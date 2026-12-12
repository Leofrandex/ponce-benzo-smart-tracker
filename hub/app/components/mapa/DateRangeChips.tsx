"use client";

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Calendar } from "lucide-react";
import { CalendarioMes } from "@/app/components/ui/CalendarioMes";
import { hoyLocal } from "@/app/lib/ui/calendario";

export interface DateRange { from: string; to: string; } // ISO yyyy-mm-dd

type Preset = "today" | "7d" | "30d" | "custom";

function isoDaysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
}
export function presetRange(p: Exclude<Preset, "custom">): DateRange {
  if (p === "today") return { from: isoDaysAgo(0), to: isoDaysAgo(0) };
  if (p === "7d") return { from: isoDaysAgo(7), to: isoDaysAgo(0) };
  return { from: isoDaysAgo(30), to: isoDaysAgo(0) };
}

function fmtShort(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("es-VE", { day: "numeric", month: "short" });
}

function RangeCalendar({ range, onPick }: { range: DateRange; onPick: (r: DateRange) => void }) {
  const [pendingFrom, setPendingFrom] = useState<string | null>(null);
  function pick(iso: string) {
    if (!pendingFrom) { setPendingFrom(iso); return; }
    const [from, to] = pendingFrom <= iso ? [pendingFrom, iso] : [iso, pendingFrom];
    setPendingFrom(null);
    onPick({ from, to });
  }
  return (
    <CalendarioMes inicial={range.to} max={hoyLocal()} onElegir={pick} autoFocus
      seleccion={pendingFrom ? { desde: pendingFrom, hasta: pendingFrom } : { desde: range.from, hasta: range.to }}
      ayuda={pendingFrom ? "Ahora elige la fecha final" : "Elige la fecha inicial"} />
  );
}

export function DateRangeChips({ range, onChange }: { range: DateRange; onChange: (r: DateRange) => void }) {
  const [preset, setPreset] = useState<Preset>("7d");
  const [calOpen, setCalOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!calOpen) return;
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setCalOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [calOpen]);

  function pickPreset(p: Exclude<Preset, "custom">) {
    setPreset(p);
    setCalOpen(false);
    onChange(presetRange(p));
  }

  const presets: { key: Exclude<Preset, "custom">; label: string }[] = [
    { key: "today", label: "Hoy" },
    { key: "7d", label: "Últimos 7 días" },
    { key: "30d", label: "Últimos 30 días" },
  ];

  return (
    <div ref={rootRef} style={{ position: "relative", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
      {presets.map(({ key, label }) => (
        <button key={key} type="button" className={`filter-chip ${preset === key ? "active" : ""}`}
          aria-pressed={preset === key} onClick={() => pickPreset(key)}>
          {label}
        </button>
      ))}
      <button type="button" className={`filter-chip ${preset === "custom" ? "active" : ""}`}
        aria-pressed={preset === "custom"} aria-expanded={calOpen}
        onClick={() => { setPreset("custom"); setCalOpen((o) => !o); }}
        style={{ display: "flex", alignItems: "center", gap: "5px" }}>
        <Calendar size={12} />
        {preset === "custom" ? `${fmtShort(range.from)} — ${fmtShort(range.to)}` : "Personalizado"}
      </button>

      <AnimatePresence>
        {calOpen && (
          <motion.div
            initial={reduce ? false : { opacity: 0, scale: 0.96, y: -4 }} animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.96, y: -4 }}
            transition={{ duration: 0.15 }}
            style={{
              position: "absolute", top: "calc(100% + 8px)", left: 0, zIndex: 1000, transformOrigin: "top left",
              background: "var(--bg-surface)", border: "1px solid var(--border)",
              borderRadius: "var(--radius-md)", padding: "14px",
              boxShadow: "0 10px 30px rgba(0, 32, 92, 0.15)",
            }}>
            <RangeCalendar range={range} onPick={(r) => { onChange(r); setCalOpen(false); }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
