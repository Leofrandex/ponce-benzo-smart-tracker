"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// Muestra una contraseña temporal una sola vez. El padre guarda la contraseña en
// estado de React y la pone en null al cerrar; nunca va a URL, storage ni consola.
export function PasswordUnaVez({ nombre, password, rutaHref, onClose }: {
  nombre: string;
  password: string;
  rutaHref?: string;
  onClose: () => void;
}) {
  const [copiada, setCopiada] = useState(false);

  useEffect(() => {
    // Captura en window: este diálogo es la capa de arriba, la ficha no debe ver el Escape.
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopImmediatePropagation(); onClose(); } };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, [onClose]);

  async function copiar() {
    try { await navigator.clipboard.writeText(password); setCopiada(true); } catch { setCopiada(false); }
  }

  return (
    <div className="modal-overlay" style={{ alignItems: "center", zIndex: 200 }} onClick={onClose}>
      <div className="modal-sheet" style={{ borderRadius: "var(--radius-xl)", maxWidth: "460px" }}
        role="dialog" aria-modal="true" aria-labelledby="pw-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="pw-title" className="modal-title">Contraseña temporal de {nombre}</h2>
        <div className="card" style={{ padding: "16px", textAlign: "center", fontFamily: "var(--font-mono, monospace)", fontSize: "var(--text-xl)", fontWeight: 700, letterSpacing: "0.5px", userSelect: "all", wordBreak: "break-all" }}>
          {password}
        </div>
        <p className="text-sm" style={{ color: "var(--warning)" }} role="note">No se volverá a mostrar. Entrégala en privado.</p>
        {rutaHref && (
          <p className="text-sm">Es mercaderista: <Link href={rutaHref} style={{ color: "var(--accent)", fontWeight: 600 }}>configura su ruta</Link>.</p>
        )}
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <button type="button" className="btn btn-secondary" onClick={copiar}>{copiada ? "Copiada" : "Copiar"}</button>
          <button type="button" className="btn btn-primary" autoFocus onClick={onClose}>Listo</button>
        </div>
      </div>
    </div>
  );
}
