"use client";

import Image from "next/image";
import { LogOut } from "lucide-react";

// Aviso a pantalla completa para el mercaderista: trabaja desde la app, el hub no le muestra nada.
export default function CuentaDeCampo({ onLogout }: { onLogout: () => void }) {
  return (
    <main style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      gap: "16px", padding: "24px", textAlign: "center", background: "var(--bg-base)" }}>
      <Image src="/pb_logo.png" alt="Ponce & Benzo" width={120} height={60} style={{ objectFit: "contain" }} />
      <p style={{ fontSize: "var(--text-lg)", fontWeight: 600, maxWidth: "360px" }}>Tu cuenta es para la app de campo. Ábrela en tu teléfono.</p>
      <button type="button" className="btn btn-primary" onClick={onLogout}>
        <LogOut size={16} aria-hidden="true" /> Cerrar sesión
      </button>
    </main>
  );
}
