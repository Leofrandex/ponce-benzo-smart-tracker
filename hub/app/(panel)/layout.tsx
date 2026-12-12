"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  LogOut, KeyRound, LayoutDashboard, ClipboardList, Map, Building2, Store, Settings, Users, MoreHorizontal,
  SquareKanban, PanelLeftClose, PanelLeftOpen, type LucideIcon,
} from "lucide-react";
import PageTransition from "@/app/components/PageTransition";
import CuentaDeCampo from "@/app/components/CuentaDeCampo";
import { CambiarPassword } from "@/app/components/usuario/CambiarPassword";
import { useAuth } from "@/app/lib/auth-context";
import { ACCOUNT_LABEL, canOpenPath, isAdmin } from "@/app/lib/permissions";
import { CONFIG_ITEM, bottomNav, initials, isActive, visibleNavGroups, type NavIcon, type NavItem } from "@/app/lib/nav";
import { browserStorage, readCollapsed, writeCollapsed } from "@/app/lib/sidebarPref";

const ICONS: Record<NavIcon, LucideIcon> = {
  inicio: LayoutDashboard, clientes: Building2, sucursales: Store, pipeline: SquareKanban,
  tareas: ClipboardList, mercaderistas: Users, mapa: Map, configuracion: Settings,
};
const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

// Bottom sheet del menú "Más": overlay, Esc / tap fuera cierran, el foco entra
// al abrir, queda atrapado adentro y vuelve al disparador al cerrar.
function MoreSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current;
    (el?.querySelector<HTMLElement>(FOCUSABLE) ?? el)?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { e.preventDefault(); onCloseRef.current(); return; }
      if (e.key !== "Tab" || !el) return;
      const items = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); prev?.focus(); };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <>
      <div className="sheet-overlay" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className="sheet" role="dialog" aria-modal="true" aria-labelledby="more-sheet-title" tabIndex={-1}>
        <div className="sheet-grip" />
        <div id="more-sheet-title" className="sheet-title">Más secciones</div>
        {children}
      </div>
    </>,
    document.body,
  );
}

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut, profile, perms, loading } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const [cambiarPw, setCambiarPw] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);
  const [tip, setTip] = useState<{ text: string; top: number; left: number } | null>(null);
  const canConfig = isAdmin(perms);
  const allowed = canOpenPath(perms, pathname);

  // Navegar cierra el sheet.
  useEffect(() => { setMoreOpen(false); }, [pathname]);

  // Un área en Sin acceso (o Configuración sin ser admin) vuelve a Inicio, ya con el perfil cargado.
  useEffect(() => {
    if (!loading && profile && !allowed) router.replace("/panel");
  }, [loading, profile, allowed, router]);

  // La preferencia se lee al montar (no hay localStorage en el servidor) y la
  // transición se activa después, para que el menú no se anime al cargar.
  useEffect(() => {
    setCollapsed(readCollapsed(browserStorage()));
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    writeCollapsed(browserStorage(), next);
    setTip(null);
  }

  // Contraído: el nombre aparece al pasar el ratón o al enfocar con teclado.
  function showTip(e: React.SyntheticEvent) {
    if (!collapsed) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tip]");
    if (!el) { setTip(null); return; }
    const r = el.getBoundingClientRect();
    setTip({ text: el.dataset.tip ?? "", top: r.top + r.height / 2, left: r.right + 10 });
  }

  function handleLogout() {
    signOut();
    router.push("/");
  }

  const navLink = (item: NavItem) => {
    const Icon = ICONS[item.icon];
    const active = isActive(item, pathname);
    return (
      <Link key={item.href} href={item.href} className={`sidebar-nav-item ${active ? "active" : ""}`}
        aria-current={active ? "page" : undefined} aria-label={collapsed ? item.label : undefined} data-tip={item.label}>
        <Icon size={20} strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
        <span className="sidebar-label">{item.label}</span>
      </Link>
    );
  };

  const { primary, more } = bottomNav(perms);
  const moreActive = more.some((i) => isActive(i, pathname));

  const dateStr = new Date().toLocaleDateString("es-VE", { weekday: "short", day: "numeric", month: "short" });

  // El mercaderista trabaja desde la app: el hub no le muestra el panel.
  if (perms.type === "mercaderista") return <CuentaDeCampo onLogout={handleLogout} />;

  return (
    <div className="app-shell">
      {/* ── SIDEBAR (desktop only) ── */}
      <aside className={`sidebar${collapsed ? " collapsed" : ""}${ready ? " sidebar-ready" : ""}`} aria-label="Menú principal"
        onMouseOver={showTip} onFocus={showTip} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)}>
        <div className="sidebar-logo">
          <Image src="/pb_logo.png" alt="Ponce & Benzo" width={120} height={60} style={{ objectFit: "contain" }} />
        </div>

        <nav className="sidebar-nav" aria-label="Secciones">
          {visibleNavGroups(perms).map((g, i) => (
            <div key={g.label ?? `g${i}`} className="sidebar-group" role="group" aria-label={g.label ?? undefined}>
              {g.label && <div className="sidebar-group-label" aria-hidden="true"><span className="sidebar-label">{g.label}</span></div>}
              {g.items.map(navLink)}
            </div>
          ))}
        </nav>

        <div className="sidebar-footer">
          {canConfig && navLink(CONFIG_ITEM)}
          <button type="button" className="sidebar-nav-item" onClick={toggleSidebar}
            aria-expanded={!collapsed} aria-label={collapsed ? "Expandir menú" : "Contraer menú"} data-tip="Expandir menú">
            {collapsed
              ? <PanelLeftOpen size={20} strokeWidth={1.8} aria-hidden="true" />
              : <PanelLeftClose size={20} strokeWidth={1.8} aria-hidden="true" />}
            <span className="sidebar-label">Contraer menú</span>
          </button>
          <div className="sidebar-user">
            <span className="sidebar-avatar" aria-hidden="true">{initials(profile?.full_name)}</span>
            <span className="sidebar-label sidebar-user-name">
              {profile?.full_name}
              <small>{perms.type ? ACCOUNT_LABEL[perms.type] : ""}</small>
            </span>
            <button type="button" className="sidebar-logout" onClick={() => setCambiarPw(true)} aria-label="Cambiar contraseña" data-tip="Cambiar contraseña">
              <KeyRound size={16} aria-hidden="true" />
            </button>
            <button type="button" className="sidebar-logout" onClick={handleLogout} aria-label="Cerrar sesión" data-tip="Cerrar sesión">
              <LogOut size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>
      {tip && collapsed && (
        <div className="sidebar-tip" role="tooltip" style={{ top: tip.top, left: tip.left }}>{tip.text}</div>
      )}

      {/* ── MAIN WRAPPER ── */}
      <div className="main-wrapper">
        <header className="header">
          <div className="header-logo">
            <Image src="/pb_logo.png" alt="Ponce & Benzo" width={90} height={44} style={{ objectFit: "contain" }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "var(--text-xs)", color: "var(--text-muted)", fontWeight: 500 }}>{dateStr}</span>
            <button
              type="button"
              onClick={() => setCambiarPw(true)}
              aria-label="Cambiar contraseña"
              style={{
                background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)",
                padding: "6px 8px", color: "var(--text-secondary)", cursor: "pointer", display: "flex", alignItems: "center",
              }}
            >
              <KeyRound size={13} />
            </button>
            <button
              onClick={handleLogout}
              aria-label="Cerrar sesión"
              style={{
                background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: "var(--radius-sm)",
                padding: "6px 12px", fontSize: "var(--text-xs)", color: "var(--text-secondary)", cursor: "pointer",
                fontFamily: "inherit", fontWeight: 500, display: "flex", alignItems: "center", gap: "5px",
              }}
            >
              <LogOut size={13} />
              Salir
            </button>
          </div>
        </header>

        <PageTransition>
          {/* Mientras redirige, la página sin acceso no se monta (ni dispara consultas). */}
          <main className="main-content">{profile && !allowed ? null : children}</main>
        </PageTransition>

        {/* Bottom Navigation (mobile only) */}
        <nav className="bottom-nav" aria-label="Secciones">
          {primary.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(item, pathname);
            return (
              <Link key={item.href} href={item.href} className={`nav-item ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}>
                <Icon size={22} strokeWidth={active ? 2.2 : 1.8} />
                <span className="nav-label">{item.label}</span>
              </Link>
            );
          })}
          {more.length > 0 && (
            <button type="button" className={`nav-item ${moreActive ? "active" : ""}`} aria-haspopup="dialog"
              aria-expanded={moreOpen} onClick={() => setMoreOpen(true)} style={{ fontFamily: "inherit" }}>
              <MoreHorizontal size={22} strokeWidth={moreActive ? 2.2 : 1.8} />
              <span className="nav-label">Más</span>
            </button>
          )}
        </nav>

        <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)}>
          <nav aria-label="Más secciones">
            {more.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActive(item, pathname);
              return (
                <Link key={item.href} href={item.href} className={`sheet-link ${active ? "active" : ""}`}
                  aria-current={active ? "page" : undefined} onClick={() => setMoreOpen(false)}>
                  <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </MoreSheet>
      </div>
      {cambiarPw && <CambiarPassword onClose={() => setCambiarPw(false)} />}
    </div>
  );
}
