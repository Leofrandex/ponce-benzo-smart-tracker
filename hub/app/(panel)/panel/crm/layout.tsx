"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/lib/auth-context";
import { hasModule } from "@/app/lib/modules";
import { PanelSkeleton } from "@/app/components/ui/Skeleton";

// Sin módulo CRM no se monta nada (tampoco consultas). La protección real es RLS.
export default function CrmLayout({ children }: { children: React.ReactNode }) {
  const { modules, loading } = useAuth();
  const router = useRouter();
  const allowed = hasModule(modules, "crm");

  useEffect(() => {
    if (!loading && !allowed) router.replace("/panel");
  }, [loading, allowed, router]);

  if (loading || !allowed) return <PanelSkeleton />;
  return <>{children}</>;
}
