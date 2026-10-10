"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { useAuth } from "@/app/lib/auth-context";
import { isCrmManager } from "@/app/lib/modules";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import {
  fetchClientContacts, fetchClientDeals, fetchClientOwners, fetchClientStores, fetchCrmClient,
  fetchCrmClients, fetchCrmUsers, fetchStages, searchClients,
} from "@/app/lib/crm/queries";
import { createCrmContact, updateCrmContact } from "@/app/lib/crm/mutations";
import { formatUsd } from "@/app/lib/crm/pipeline";
import type { CrmContact } from "@/app/lib/crm/types";
import { DealCard } from "@/app/components/crm/KanbanBoard";
import { NewDealModal } from "@/app/components/crm/NewDealModal";
import { NewClientModal } from "@/app/components/crm/NewClientModal";
import { ContactFormModal, type ContactFormValue } from "@/app/components/clientes/ContactFormModal";
import { Select } from "@/app/components/ui/Select";
import SectionError from "@/app/components/ui/SectionError";
import { DetailSkeleton } from "@/app/components/ui/Skeleton";
import type { Contact } from "@/app/lib/types";

export default function CrmClientePage() {
  const { clientId } = useParams<{ clientId: string }>();
  const router = useRouter();
  const { profile, modules } = useAuth();
  const manager = isCrmManager(modules);
  const { data: client, loading, error, refetch } = useSupabaseQuery(() => fetchCrmClient(clientId), [clientId], "crm:client");
  const contacts = useSupabaseQuery(() => fetchClientContacts(clientId), [clientId], "client:contacts");
  const stores = useSupabaseQuery(() => fetchClientStores(clientId), [clientId], "client:stores");
  const deals = useSupabaseQuery(() => fetchClientDeals(clientId), [clientId], "client:deals");
  // client_assignments solo muestra las filas propias al vendedor: el nombre de los demás sale de la búsqueda.
  const { data: owners } = useSupabaseQuery(async () => {
    const own = await fetchClientOwners(clientId);
    const c = await fetchCrmClient(clientId);
    const hit = c ? (await searchClients(c.name)).find((h) => h.client_id === clientId) : undefined;
    return hit?.atendido_por || own.join(", ");
  }, [clientId], "client:owners");
  const { data: stages } = useSupabaseQuery(fetchStages, [], "crm:stages");
  const { data: allClients, refetch: refetchClients } = useSupabaseQuery(fetchCrmClients, [], "crm:clients");
  const { data: users } = useSupabaseQuery(fetchCrmUsers, [], "crm:users");

  const [editing, setEditing] = useState<CrmContact | null>(null);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactStore, setContactStore] = useState("");
  const [newDeal, setNewDeal] = useState(false);
  const [newClient, setNewClient] = useState(false);
  const [createdClientId, setCreatedClientId] = useState<string | undefined>();

  if (error) return <SectionError what="el cliente" detail={error} onRetry={refetch} />;
  if (loading) return <DetailSkeleton back="Clientes" />;
  if (!client) return <div className="empty-state"><p>No encontramos este cliente o no tenés acceso.</p><Link href="/panel/crm/clientes">Volver</Link></div>;

  const open = (deals.data ?? []).filter((d) => !d.closed_at);
  const closed = (deals.data ?? []).filter((d) => d.closed_at);

  const openContact = (c: CrmContact | null) => { setEditing(c); setContactStore(c?.store_id ?? ""); setContactOpen(true); };
  const onSave = async (v: ContactFormValue): Promise<{ error?: string }> => {
    const storeId = contactStore || null;
    const { error: e } = editing ? await updateCrmContact(editing.contact_id, storeId, v) : await createCrmContact(clientId, storeId, v);
    if (e) return { error: e };
    setContactOpen(false);
    contacts.refetch();
    return {};
  };

  return (
    <>
      <Link href="/panel/crm/clientes" className="text-muted text-sm" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
        <ArrowLeft size={14} /> Clientes
      </Link>
      <div>
        <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600 }}>
          {client.name} {client.status === "prospecto" && <span className="badge badge-warning">Prospecto</span>}
        </h1>
        <p className="text-muted text-sm" style={{ marginTop: "4px" }}>
          {client.rif ? `RIF ${client.rif} · ` : ""}Lo atiende: {owners || "sin vendedor"} · {(stores.data ?? []).length} sucursales
        </p>
      </div>

      <section className="card" style={{ padding: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="section-title">Oportunidades abiertas</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setNewDeal(true)}><Plus size={14} /> Nueva</button>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "8px", marginTop: "8px" }}>
          {open.map((d) => <DealCard key={d.deal_id} deal={d} />)}
        </div>
        {open.length === 0 && <p className="text-muted text-sm">Ninguna abierta.</p>}
        {closed.length > 0 && (
          <details style={{ marginTop: "12px" }}>
            <summary className="text-sm">Cerradas ({closed.length})</summary>
            <ul style={{ marginTop: "6px", fontSize: "var(--text-sm)" }}>
              {closed.map((d) => (
                <li key={d.deal_id}><Link href={`/panel/crm/oportunidades/${d.deal_id}`}>{d.title}</Link> <span className="text-muted">· {formatUsd(d.amount)} · {d.closed_at!.slice(0, 10)}</span></li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="card" style={{ padding: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="section-title">Contactos</h2>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => openContact(null)}><Plus size={14} /> Contacto</button>
        </div>
        {contacts.error ? <SectionError what="los contactos" detail={contacts.error} compact onRetry={contacts.refetch} /> : (
          <ul style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "8px", fontSize: "var(--text-sm)" }}>
            {(contacts.data ?? []).map((c) => (
              <li key={c.contact_id}>
                <button type="button" onClick={() => openContact(c)} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 600, color: "var(--text-primary)", fontFamily: "inherit" }}>{c.full_name}</button>
                <span className="text-muted"> · {[c.role_title, c.store_name ?? "Sede", c.phone, c.email].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
            {(contacts.data ?? []).length === 0 && <li className="text-muted">Sin contactos.</li>}
          </ul>
        )}
      </section>

      <section className="card" style={{ padding: "16px" }}>
        <h2 className="section-title">Sucursales</h2>
        <ul style={{ marginTop: "8px", fontSize: "var(--text-sm)" }}>
          {(stores.data ?? []).map((s) => <li key={s.store_id}><Link href={`/panel/tiendas/${s.store_id}`}>{s.name}</Link></li>)}
          {(stores.data ?? []).length === 0 && <li className="text-muted">Sin sucursales todavía.</li>}
        </ul>
      </section>

      <ContactFormModal open={contactOpen} contact={editing as unknown as Contact | null} hidePrimary={!contactStore}
        onClose={() => setContactOpen(false)} onSave={onSave}
        extra={(stores.data ?? []).length > 0 && (
          <div style={{ marginTop: "10px" }}>
            <Select label="Sucursal del contacto" value={contactStore} placeholder="Sede (sin sucursal)" onChange={setContactStore}
              options={(stores.data ?? []).map((s) => ({ value: s.store_id, label: s.name }))} />
          </div>
        )} />
      <NewDealModal open={newDeal} stages={stages ?? []} clients={allClients ?? []} users={users ?? []} canPickOwner={manager}
        myId={profile?.id ?? ""} initialClientId={createdClientId ?? clientId} onClose={() => { setNewDeal(false); setCreatedClientId(undefined); }}
        onCreated={(id) => { setNewDeal(false); deals.refetch(); router.push(`/panel/crm/oportunidades/${id}`); }}
        onNewClient={() => setNewClient(true)} />
      <NewClientModal open={newClient} onClose={() => setNewClient(false)} onCreated={async (id) => { setNewClient(false); await refetchClients(); setCreatedClientId(id); }} />
    </>
  );
}
