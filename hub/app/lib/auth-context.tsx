"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import type { User } from "./types";
import { getSupabaseBrowser } from "./supabase/client";
import { clearQueryCache } from "./hooks/useSupabaseQuery";
import type { UserModule } from "./modules";

interface AuthContextType {
  profile: User | null;
  modules: UserModule[];
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  profile: null,
  modules: [],
  loading: true,
  signIn: async () => ({ error: "no-provider" }),
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const supabase = getSupabaseBrowser();
  const [profile, setProfile] = useState<User | null>(null);
  const [modules, setModules] = useState<UserModule[]>([]);
  const [loading, setLoading] = useState(true);
  const lastUserId = useRef<string | null | undefined>(undefined);

  // Carga el perfil y sus módulos. Si la lectura de módulos falla, queda [] y
  // el usuario ve solo el tracker (como antes del CRM): nunca se queda sin panel.
  async function loadProfile(userId: string | undefined) {
    if (!userId) { setProfile(null); setModules([]); return; }
    const [{ data }, { data: mods }] = await Promise.all([
      supabase.from("users").select("*").eq("id", userId).single(),
      supabase.from("user_modules").select("module, role").eq("user_id", userId),
    ]);
    setProfile((data as User) ?? null);
    setModules((mods as UserModule[] | null) ?? []);
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }: { data: { session: Session | null } }) => {
      lastUserId.current ??= data.session?.user.id ?? null;
      await loadProfile(data.session?.user.id);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      // Los datos cacheados son del usuario anterior: otro usuario no debe verlos ni un instante.
      // (SIGNED_IN también llega al recuperar la sesión o volver a la pestaña: solo cuenta si cambió el usuario.)
      const uid = session?.user.id ?? null;
      if (event === "SIGNED_OUT" || uid !== lastUserId.current) clearQueryCache();
      lastUserId.current = uid;
      // Fuera del callback: Supabase lo llama con el lock de auth tomado y
      // loadProfile necesita ese lock (getSession) -> deadlock y el login se
      // queda en "Entrando..." si había una sesión vieja que refrescar.
      setTimeout(() => { void loadProfile(session?.user.id); }, 0);
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) return { error: error.message };
    return { error: null };
  }

  async function signOut() {
    await supabase.auth.signOut();
    clearQueryCache();
    setProfile(null);
    setModules([]);
  }

  return (
    <AuthContext.Provider value={{ profile, modules, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
