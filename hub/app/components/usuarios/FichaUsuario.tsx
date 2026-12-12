"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Segmented from "@/app/components/ui/Segmented";
import { Checkbox } from "@/app/components/ui/Checkbox";
import { ACCOUNT_LABEL, type AccountType, type Nivel } from "@/app/lib/permissions";
import { controles, hayCambios, normalizar, type FichaState } from "@/app/lib/usuarios/fichaRules";
import { codigoDeError, errorHumano } from "@/app/lib/usuarios/errores";
import { validarAlta } from "@/app/lib/usuarios/validar";
import type { UsuarioFila } from "@/app/lib/usuarios/filtros";
import { fetchClientesDe, negociosAbiertosDe, type ClienteOpcion } from "@/app/lib/queries/usuarios";
import { SelectorClientes } from "./SelectorClientes";
import { ReasignarNegocios, type Candidato } from "./ReasignarNegocios";

const TIPO_DESC: Record<AccountType, string> = {
  administrador: "Ve y edita todo, incluida la configuración.",
  miembro: "Entra al hub con las áreas que se le den.",
  mercaderista: "Solo usa la app de campo.",
};
const NIVELES: { value: Nivel; label: string }[] = [
  { value: "ninguno", label: "Sin acceso" }, { value: "lectura", label: "Lectura" }, { value: "edicion", label: "Edición" },
];
const AREAS = [["cartera", "Cartera"], ["ventas", "Ventas"], ["trade", "Trade"]] as const;

export interface ResultadoGuardado { nombre: string; userId: string; tipo: AccountType; password?: string }

const desdeFila = (u: UsuarioFila, ids: string[]): FichaState => normalizar({
  account_type: u.account_type, cartera: u.perm_cartera, ventas: u.perm_ventas, trade: u.perm_trade,
  can_report_adhoc: u.can_report_adhoc, active: u.active, client_ids: ids,
});
const NUEVO: FichaState = { account_type: "miembro", cartera: "ninguno", ventas: "ninguno", trade: "ninguno", can_report_adhoc: false, active: true, client_ids: [] };

// Ficha lateral: edita un usuario existente o da de alta uno nuevo (usuario === null).
export function FichaUsuario({ usuario, esYoMismo, clientes, usuarios, onClose, onGuardado, onPassword }: {
  usuario: UsuarioFila | null;
  esYoMismo: boolean;
  clientes: ClienteOpcion[];
  usuarios: UsuarioFila[];
  onClose: () => void;
  onGuardado: (r: ResultadoGuardado) => void | Promise<void>;
  onPassword: (nombre: string, password: string) => void;
}) {
  const alta = usuario === null;
  const [orig, setOrig] = useState<FichaState | null>(alta ? NUEVO : null);
  const [st, setSt] = useState<FichaState>(NUEVO);
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [cargaError, setCargaError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmaCierre, setConfirmaCierre] = useState(false);
  const [confirmaPw, setConfirmaPw] = useState(false);
  const [abiertos, setAbiertos] = useState(0);
  const [contando, setContando] = useState(false);
  // Lo último que tuvo como miembro, para no perderlo si cambia de tipo y se arrepiente.
  const memo = useRef<Pick<FichaState, "cartera" | "ventas" | "trade" | "client_ids">>({ cartera: "ninguno", ventas: "ninguno", trade: "ninguno", client_ids: [] });
  const panel = useRef<HTMLDivElement>(null);

  // Carga la cartera asignada del usuario que se edita.
  useEffect(() => {
    if (!usuario) return;
    let vivo = true;
    fetchClientesDe(usuario.id).then((ids) => {
      if (!vivo) return;
      const o = desdeFila(usuario, ids);
      setOrig(o); setSt(o);
      memo.current = { cartera: usuario.perm_cartera, ventas: usuario.perm_ventas, trade: usuario.perm_trade, client_ids: ids };
    }).catch(() => { if (vivo) setCargaError("No se pudo cargar la ficha. Cierra e intenta de nuevo."); });
    return () => { vivo = false; };
  }, [usuario]);

  useEffect(() => { panel.current?.focus(); }, []);

  const ctl = controles(st, esYoMismo);
  const errAlta = alta ? validarAlta({ full_name: nombre, email: correo }) : {};
  const sinAreas = st.account_type === "miembro" && st.cartera === "ninguno" && st.ventas === "ninguno" && st.trade === "ninguno";
  const sucio = alta ? !!(nombre || correo) || hayCambios(st, NUEVO) : !!orig && hayCambios(st, orig);

  const cambiar = (patch: Partial<FichaState>) => {
    setError(null);
    setSt((s) => {
      const next = { ...s, ...patch };
      if (patch.account_type && patch.account_type !== s.account_type) {
        if (s.account_type === "miembro") memo.current = { cartera: s.cartera, ventas: s.ventas, trade: s.trade, client_ids: s.client_ids };
        if (patch.account_type === "miembro") Object.assign(next, memo.current);
      }
      return normalizar(next);
    });
  };

  // ¿Este cambio le quita Ventas o desactiva a alguien con negocios abiertos?
  const pierdeVentas = !alta && !!orig && orig.ventas !== "ninguno" && st.ventas === "ninguno";
  const desactiva = !alta && !!orig && orig.active && !st.active;
  const requiereReasignar = pierdeVentas || desactiva;

  // contando: Guardar queda bloqueado hasta saber cuántos negocios hay. seq descarta respuestas viejas.
  // Si el conteo falla se deja guardar: la RPC es la guarda real y, si rechaza, se vuelve a contar.
  const seq = useRef(0);
  const contar = useCallback(async () => {
    if (!usuario) return;
    const mi = ++seq.current;
    setContando(true);
    let n = 0;
    try { n = await negociosAbiertosDe(usuario.id); } catch { n = 0; }
    if (mi !== seq.current) return;
    setAbiertos(n); setContando(false);
  }, [usuario]);

  useEffect(() => {
    if (requiereReasignar) contar();
    else { seq.current++; setAbiertos(0); setContando(false); }
  }, [requiereReasignar, contar]);

  const candidatos: Candidato[] = useMemo(() => usuarios
    .filter((u) => u.active && u.id !== usuario?.id && (u.account_type === "administrador" || (u.account_type === "miembro" && u.perm_ventas === "edicion")))
    .map((u) => ({ id: u.id, name: u.full_name })), [usuarios, usuario]);

  const bloqueaReasignar = requiereReasignar && abiertos > 0;
  const puedeGuardar = !busy && !contando && sucio && !bloqueaReasignar && !sinAreas && (!alta || (!errAlta.full_name && !errAlta.email));

  function cerrar() {
    if (sucio && !confirmaCierre) { setConfirmaCierre(true); return; }
    onClose();
  }
  useEffect(() => {
    // Escape cierra solo la capa de arriba; sobre el aviso de cambios nunca descarta.
    const h = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmaCierre) setConfirmaCierre(false);
      else if (confirmaPw) setConfirmaPw(false);
      else cerrar();
    };
    document.addEventListener("keydown", h);
    return () => document.removeEventListener("keydown", h);
  });

  async function llamar(url: string, method: string, body?: unknown): Promise<{ ok: boolean; json: Record<string, unknown> }> {
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      return { ok: res.ok, json };
    } catch {
      return { ok: false, json: {} };
    }
  }

  const cuerpo = () => ({
    account_type: st.account_type, perm_cartera: st.cartera, perm_ventas: st.ventas, perm_trade: st.trade,
    can_report_adhoc: st.can_report_adhoc, active: st.active, client_ids: st.client_ids,
  });

  async function guardar() {
    setBusy(true); setError(null);
    if (alta) {
      const r = await llamar("/api/usuarios", "POST", { full_name: nombre.trim(), email: correo.trim(), ...cuerpo() });
      setBusy(false);
      if (!r.ok) { setError(errorHumano(String(r.json.error ?? ""))); return; }
      await onGuardado({ nombre: nombre.trim(), userId: String(r.json.user_id), tipo: st.account_type, password: String(r.json.password) });
      return;
    }
    const r = await llamar(`/api/usuarios/${usuario!.id}`, "PATCH", cuerpo());
    setBusy(false);
    if (!r.ok) {
      const code = String(r.json.error ?? "");
      setError(errorHumano(code));
      if (codigoDeError(code) === "tiene_negocios_abiertos") contar();
      return;
    }
    await onGuardado({ nombre: usuario!.full_name, userId: usuario!.id, tipo: st.account_type });
  }

  async function restablecer() {
    setBusy(true); setError(null); setConfirmaPw(false);
    const r = await llamar(`/api/usuarios/${usuario!.id}/contrasena`, "POST");
    setBusy(false);
    if (!r.ok || typeof r.json.password !== "string") { setError(errorHumano(String(r.json.error ?? ""))); return; }
    onPassword(usuario!.full_name, r.json.password);
  }

  const titulo = alta ? "Usuario nuevo" : usuario!.full_name;
  const cargando = !alta && !orig && !cargaError;

  return (
    <div className="usr-overlay" onClick={cerrar}>
      <div ref={panel} tabIndex={-1} className="usr-panel" role="dialog" aria-modal="true" aria-labelledby="usr-title" onClick={(e) => e.stopPropagation()}>
        <header className="usr-head">
          <div style={{ minWidth: 0 }}>
            <h2 id="usr-title" className="modal-title" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{titulo}</h2>
            {!alta && <div className="text-sm text-muted" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{usuario!.email}</div>}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={cerrar} aria-label="Cerrar ficha">Cerrar</button>
        </header>

        <div className="usr-body">
          {cargaError && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{cargaError}</p>}
          {cargando && <p className="text-sm text-muted" role="status">Cargando…</p>}
          {(alta || orig) && (
            <>
              {alta && (
                <>
                  <div>
                    <label htmlFor="usr-nombre" className="form-label">Nombre completo *</label>
                    <input id="usr-nombre" className="form-input" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
                  </div>
                  <div>
                    <label htmlFor="usr-correo" className="form-label">Correo *</label>
                    <input id="usr-correo" className="form-input" type="email" value={correo} onChange={(e) => setCorreo(e.target.value)} />
                  </div>
                </>
              )}

              <section>
                <div className="form-label">Tipo de cuenta</div>
                <Segmented ariaLabel="Tipo de cuenta" value={st.account_type} disabled={!ctl.tipo}
                  options={(Object.keys(ACCOUNT_LABEL) as AccountType[]).map((t) => ({ value: t, label: ACCOUNT_LABEL[t] }))}
                  onChange={(t) => cambiar({ account_type: t })} />
                <p className="text-xs text-muted" style={{ marginTop: "6px" }}>
                  {TIPO_DESC[st.account_type]}{esYoMismo ? " No puedes cambiar tu propio tipo." : ""}
                </p>
              </section>

              <section style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <div className="form-label" style={{ marginBottom: 0 }}>Áreas</div>
                {AREAS.map(([k, label]) => (
                  <div key={k} style={{ display: "flex", alignItems: "center", gap: "10px", justifyContent: "space-between" }}>
                    <span className="text-sm" style={{ fontWeight: 600, minWidth: "64px" }}>{label}</span>
                    <Segmented ariaLabel={`Acceso a ${label}`} value={st[k]} disabled={!ctl.areas} style={{ flex: 1 }}
                      options={NIVELES} onChange={(v) => cambiar({ [k]: v })} />
                  </div>
                ))}
                {!ctl.areas && <p className="text-xs text-muted">{st.account_type === "administrador" ? "Un administrador tiene edición en todo." : "Un mercaderista no usa las áreas del hub."}</p>}
                {sinAreas && <p className="text-xs" role="alert" style={{ color: "var(--warning)" }}>Un miembro necesita al menos un área. Si no debe entrar, desactiva la cuenta.</p>}
              </section>

              {ctl.suelto && (
                <section>
                  <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "var(--text-sm)" }}>
                    <Checkbox checked={st.can_report_adhoc} label="Reporte suelto" onChange={(v) => cambiar({ can_report_adhoc: v })} />
                    <span><b>Reporte suelto.</b> Puede reportar en cualquier sucursal desde la app.</span>
                  </label>
                </section>
              )}

              {ctl.clientes && (
                <section>
                  <div className="form-label">Clientes asignados</div>
                  <SelectorClientes clientes={clientes} value={st.client_ids} onChange={(ids) => cambiar({ client_ids: ids })} />
                </section>
              )}

              {!alta && (
                <section>
                  <label style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "var(--text-sm)" }}>
                    <Checkbox checked={st.active} disabled={!ctl.activo} label="Cuenta activa" onChange={(v) => cambiar({ active: v })} />
                    <span><b>Cuenta activa.</b> Desactivar bloquea el inicio de sesión en el hub y en la app.{esYoMismo ? " No puedes desactivar tu propia cuenta." : ""}</span>
                  </label>
                </section>
              )}

              {bloqueaReasignar && usuario && (
                <ReasignarNegocios desde={usuario.id} cantidad={abiertos} candidatos={candidatos} onHecho={contar} />
              )}

              {!alta && (
                <section>
                  {confirmaPw ? (
                    <div className="card" style={{ padding: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
                      <p className="text-sm">¿Restablecer la contraseña de {usuario!.full_name}? La actual dejará de funcionar.</p>
                      <div style={{ display: "flex", gap: "8px" }}>
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={restablecer}>Restablecer</button>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmaPw(false)}>Cancelar</button>
                      </div>
                    </div>
                  ) : (
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setConfirmaPw(true)}>Restablecer contraseña</button>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        <footer className="usr-foot">
          {error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{error}</p>}
          {confirmaCierre && (
            <div role="alertdialog" aria-label="Cambios sin guardar" className="text-sm" style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
              <span>Hay cambios sin guardar.</span>
              <button type="button" className="btn btn-danger btn-sm" onClick={onClose}>Descartar</button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirmaCierre(false)}>Seguir editando</button>
            </div>
          )}
          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-secondary" onClick={cerrar}>Cancelar</button>
            <button type="button" className="btn btn-primary" disabled={!puedeGuardar} onClick={guardar}>
              {busy ? "Guardando…" : alta ? "Crear usuario" : "Guardar"}
            </button>
          </div>
        </footer>
      </div>
      <style>{`
        .usr-overlay { position: fixed; inset: 0; z-index: 100; background: rgba(0,0,0,0.5); display: flex; justify-content: flex-end; }
        .usr-panel { background: var(--bg-surface); width: 100%; height: 100%; display: flex; flex-direction: column; outline: none; }
        .usr-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; padding: 18px 20px; border-bottom: 1px solid var(--border); }
        .usr-body { flex: 1; overflow-y: auto; padding: 18px 20px; display: flex; flex-direction: column; gap: 20px; }
        .usr-foot { padding: 14px 20px; border-top: 1px solid var(--border); display: flex; flex-direction: column; gap: 10px; }
        @media (min-width: 1024px) {
          .usr-panel { width: 480px; border-left: 1px solid var(--border); animation: usrIn 0.2s var(--ease); }
        }
        @keyframes usrIn { from { transform: translateX(100%); } to { transform: translateX(0); } }
      `}</style>
    </div>
  );
}
