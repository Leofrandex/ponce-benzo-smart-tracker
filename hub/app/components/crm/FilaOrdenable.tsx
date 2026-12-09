"use client";

import { useSortable } from "@dnd-kit/sortable";
import { GripVertical } from "lucide-react";

// Fila de lista arrastrable (ratón, dedo y teclado: Espacio levanta, flechas mueven, Espacio suelta).
export function FilaOrdenable({ id, etiqueta, children }: { id: string; etiqueta: string; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <li ref={setNodeRef} style={{
      display: "flex", alignItems: "center", gap: "8px", padding: "6px 12px", borderBottom: "1px solid var(--border)",
      background: "var(--bg-card)", transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined,
      transition, opacity: isDragging ? 0.5 : undefined, listStyle: "none",
    }}>
      <button type="button" {...attributes} {...listeners} aria-label={`Mover ${etiqueta}. Espacio para levantar, flechas para mover`}
        style={{ border: "none", background: "transparent", cursor: "grab", padding: "4px", color: "var(--text-muted)", display: "flex", touchAction: "none" }}>
        <GripVertical size={16} aria-hidden />
      </button>
      {children}
    </li>
  );
}
