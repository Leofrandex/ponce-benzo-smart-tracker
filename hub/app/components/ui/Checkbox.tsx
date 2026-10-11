"use client";

import { Check, Minus } from "lucide-react";
import { siguienteCheck, type CheckState } from "@/app/lib/ui/checkbox";

// Casilla del hub. Es un <button role="checkbox">: Espacio la alterna sola y,
// dentro de un <label>, el texto del label también la activa.
export function Checkbox({ checked, onChange, label, disabled }: {
  checked: CheckState;
  onChange: (next: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button type="button" role="checkbox" aria-checked={checked} aria-label={label} disabled={disabled}
      className={`ui-check${checked !== false ? " on" : ""}`} onClick={() => onChange(siguienteCheck(checked))}>
      {checked === true && <Check size={11} strokeWidth={3} aria-hidden />}
      {checked === "mixed" && <Minus size={11} strokeWidth={3} aria-hidden />}
    </button>
  );
}
