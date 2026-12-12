import "server-only";
import { createClient } from "@supabase/supabase-js";

// Cliente con la clave de servicio: salta RLS. Solo en rutas de servidor
// (hub/app/api/**), nunca en un archivo "use client".
export function createAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Falta configurar la clave de servicio de Supabase");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
