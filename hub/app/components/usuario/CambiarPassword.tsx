"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { getSupabaseBrowser } from "@/app/lib/supabase/client";
import { validarNuevaPassword } from "@/app/lib/usuarios/validar";
import { errorHumano } from "@/app/lib/usuarios/errores";

// Cambio de la contraseña propia. Los campos viven solo en estado de React y se
// vacían al cerrar; la contraseña no va a consola, URL ni storage.
export function CambiarPassword({ onClose }: { onClose: () => void }) {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  function cerrar() { setA(""); setB(""); onCloseRef.current(); }

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopImmediatePropagation(); setA(""); setB(""); onCloseRef.current(); }
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    const v = validarNuevaPassword(a, b);
    if (v) { setError(v); return; }
    setError(null);
    setGuardando(true);
    const { error: err } = await getSupabaseBrowser().auth.updateUser({ password: a });
    setGuardando(false);
    if (err) {
      setError(/different from the old password/i.test(err.message)
        ? "La contraseña nueva tiene que ser distinta de la actual."
        : /weak|password should contain|at least/i.test(err.message)
          ? "La contraseña es muy débil. Usa al menos 8 caracteres con letras y números."
          : errorHumano(err.message));
      return;
    }
    setA(""); setB("");
    setListo(true);
  }

  return createPortal(
    <div className="modal-overlay" style={{ alignItems: "center", zIndex: 200 }} onClick={cerrar}>
      <div className="modal-sheet" style={{ borderRadius: "var(--radius-xl)", maxWidth: "420px" }}
        role="dialog" aria-modal="true" aria-labelledby="cp-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="cp-title" className="modal-title">Cambiar contraseña</h2>
        {listo ? (
          <>
            <p className="text-sm" role="status">Contraseña actualizada.</p>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-primary" autoFocus onClick={cerrar}>Listo</button>
            </div>
          </>
        ) : (
          <form onSubmit={guardar} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div className="form-group">
              <label className="form-label" htmlFor="cp-nueva">Contraseña nueva</label>
              <input id="cp-nueva" className="form-input" type="password" autoComplete="new-password" autoFocus
                value={a} onChange={(e) => setA(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="cp-repetir">Repite la contraseña</label>
              <input id="cp-repetir" className="form-input" type="password" autoComplete="new-password"
                value={b} onChange={(e) => setB(e.target.value)} />
            </div>
            {error && <p className="text-sm" role="alert" style={{ color: "var(--danger)" }}>{error}</p>}
            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-secondary" onClick={cerrar}>Cancelar</button>
              <button type="submit" className="btn btn-primary" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
            </div>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}
