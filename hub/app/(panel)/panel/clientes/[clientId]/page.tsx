"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { useAuth } from "@/app/lib/auth-context";
import { canEdit, isAdmin } from "@/app/lib/permissions";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import {
  fetchClientContacts, fetchClientDeals, fetchClientOwners, fetchCrmClient,
  fetchCrmClients, fetchCrmUsers, fetchStages, searchClients,
} from "@/app/lib/crm/queries";
import { createCrmContact, updateCrmContact } from "@/app/lib/crm/mutations";
import { formatUsd } from "@/app/lib/crm/pipeline";
import type { CrmContact, StageKind } from "@/app/lib/crm/types";
import { fetchClienteSucursales } from "@/app/lib/clientes/queries";
import { etapaDeOportunidad, formatCumple, parseFichaTab, RESULTADO_LABEL, type FichaTab } from "@/app/lib/clientes/ficha";
import { formatFecha } from "@/app/lib/ui/calendario";
import { formatUltimaVisita } from "@/app/lib/clientes/lista";
import { iso } from "@/app/components/dashboard/TimePeriodSelector";
import { CHANNEL_LABELS } from "@/app/components/clientes/ClientesTable";
import { NewDealModal } from "@/app/components/crm/NewDealModal";
import { NewClientModal } from "@/app/components/crm/NewClientModal";
import { ContactFormModal, type ContactFormValue } from "@/app/components/clientes/ContactFormModal";
import { Select } from "@/app/components/ui/Select";
import Segmented from "@/app/components/ui/Segmented";
import SectionError from "@/app/components/ui/SectionError";
import { DetailSkeleton } from "@/app/components/ui/Skeleton";
import type { Contact } from "@/app/lib/types";

const KIND_COLOR: Record<StageKind, string> = { open: "var(--accent)", won: "var(--success)", lost: "var(--danger)" };

function FichaInner() {
  const { clientId } = useParams<{ clientId: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const tab = parseFichaTab(sp.get("tab"));
  const setTab = (t: FichaTab) => router.replace(t === "sucursales" ? pathname : `${pathname}?tab=${t}`, { scroll: false });

  const { profile, perms } = useAuth();
  const ventas = canEdit(perms, "ventas");
  const cartera = canEdit(perms, "cartera");
  const manager = isAdmin(perms);
  const hoy = iso(new Date());

  const { data: client, loading, error, refetch } = useSupabaseQuery(() => fetchCrmClient(clientId), [clientId], "crm:client");
  const contacts = useSupabaseQuery(() => fetchClientContacts(clientId), [clientId], "client:contacts");
  const sucursales = useSupabaseQuery(() => fetchClienteSucursales(clientId), [clientId], "client:sucursales");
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
  if (!client) {
    return (
      <div className="empty-state">
        <p>No encontramos este cliente o no tienes acceso.</p>
        <Link href="/panel/clientes">Volver a Clientes</Link>
      </div>
    );
  }

  const stores = sucursales.data ?? [];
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
      <Link href="/panel/clientes" className="text-muted text-sm" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
        <ArrowLeft size={14} /> Clientes
      </Link>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: "var(--text-xl)", fontWeight: 600, display: "flex", alignItems: "center", gap: "8px" }}>
            {client.name}
            {client.status === "prospecto"
              ? <span className="badge badge-warning">Prospecto</span>
              : <span className="badge badge-success">Activo</span>}
          </h1>
          <p className="text-muted text-sm" style={{ marginTop: "4px" }}>
            {[client.rif && `RIF ${client.rif}`, client.business_channel && `Canal: ${CHANNEL_LABELS[client.business_channel] ?? client.business_channel}`, `Lo atiende: ${owners || "sin asignar"}`]
              .filter(Boolean).join(" · ")}
          </p>
        </div>
        {ventas && (
          <button type="button" className="btn-crear" onClick={() => setNewDeal(true)}><Plus size={14} /> Oportunidad</button>
        )}
      </div>

      <Segmented<FichaTab> ariaLabel="Secciones del cliente" value={tab} onChange={setTab} options={[
        { value: "sucursales", label: `Sucursales (${stores.length})` },
        { value: "contactos", label: `Contactos (${(contacts.data ?? []).length})` },
        { value: "oportunidades", label: `Oportunidades (${(deals.data ?? []).length})` },
      ]} />

      {tab === "sucursales" && (
        <section className="card" style={{ padding: "16px" }}>
          {sucursales.error ? <SectionError what="las sucursales" detail={sucursales.error} compact onRetry={sucursales.refetch} /> : (
            <div style={{ overflowX: "auto" }}>
              <table className="cfg-table tabla-fija">
                <thead><tr><th>Nombre</th><th>Estado</th><th>Municipio</th><th>Última visita</th></tr></thead>
                <tbody>
                  {stores.map((s) => (
                    <tr key={s.store_id} className="fila-link" onClick={() => router.push(`/panel/tiendas/${s.store_id}`)}>
                      <td><Link href={`/panel/tiendas/${s.store_id}`} onClick={(e) => e.stopPropagation()}>{s.name}</Link></td>
                      <td>{s.estado ?? "—"}</td>
                      <td>{s.municipio ?? "—"}</td>
                      <td>{formatUltimaVisita(s.ultima_visita, hoy)}</td>
                    </tr>
                  ))}
                  {stores.length === 0 && <tr><td colSpan={4} className="text-muted">Sin sucursales todavía.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "contactos" && (
        <section className="card" style={{ padding: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h2 className="section-title">Contactos</h2>
            {cartera && <button type="button" className="btn-crear" onClick={() => openContact(null)}><Plus size={14} /> Contacto</button>}
          </div>
          {contacts.error ? <SectionError what="los contactos" detail={contacts.error} compact onRetry={contacts.refetch} /> : (
            <div style={{ overflowX: "auto", marginTop: "8px" }}>
              <table className="cfg-table tabla-fija">
                <thead><tr><th>Nombre</th><th>Cargo</th><th>Dónde</th><th>Teléfono</th><th>Cumpleaños</th></tr></thead>
                <tbody>
                  {(contacts.data ?? []).map((c) => (
                    <tr key={c.contact_id}>
                      <td>
                        {cartera ? (
                          <button type="button" onClick={() => openContact(c)}
                            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 600, color: "var(--text-primary)", fontFamily: "inherit" }}>
                            {c.full_name}
                          </button>
                        ) : <strong>{c.full_name}</strong>}
                      </td>
                      <td>{c.role_title ?? "—"}</td>
                      <td>{c.store_name ?? <span className="badge badge-accent">Sede</span>}</td>
                      <td>{c.phone ?? "—"}</td>
                      <td>{formatCumple(c.birthday)}</td>
                    </tr>
                  ))}
                  {(contacts.data ?? []).length === 0 && <tr><td colSpan={5} className="text-muted">Sin contactos.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "oportunidades" && (
        <section className="card" style={{ padding: "16px" }}>
          <h2 className="section-title">Abiertas</h2>
          {deals.error ? <SectionError what="las oportunidades" detail={deals.error} compact onRetry={deals.refetch} /> : (
            <>
              <div style={{ overflowX: "auto", marginTop: "8px" }}>
                <table className="cfg-table tabla-fija">
                  <thead><tr><th>Nombre</th><th>Etapa</th><th className="cfg-num">Monto</th><th>Cierre esperado</th><th>Responsable</th></tr></thead>
                  <tbody>
                    {open.map((d) => {
                      const et = etapaDeOportunidad(d.stage_id, stages ?? []);
                      return (
                        <tr key={d.deal_id} className="fila-link" onClick={() => router.push(`/panel/crm/oportunidades/${d.deal_id}`)}>
                          <td><Link href={`/panel/crm/oportunidades/${d.deal_id}`} onClick={(e) => e.stopPropagation()}>{d.title}</Link></td>
                          <td><span className="etapa-punto" style={{ background: KIND_COLOR[et.kind] }} aria-hidden />{et.nombre}</td>
                          <td className="cfg-num">{formatUsd(d.amount)}</td>
                          <td>{d.expected_close_date ? formatFecha(d.expected_close_date) : "—"}</td>
                          <td>{d.owner_name}</td>
                        </tr>
                      );
                    })}
                    {open.length === 0 && <tr><td colSpan={5} className="text-muted">Ninguna abierta.</td></tr>}
                  </tbody>
                </table>
              </div>
              {closed.length > 0 && (
                <details style={{ marginTop: "12px" }}>
                  <summary className="text-sm">Cerradas ({closed.length})</summary>
                  <div style={{ overflowX: "auto", marginTop: "6px" }}>
                    <table className="cfg-table tabla-fija">
                      <thead><tr><th>Nombre</th><th>Resultado</th><th className="cfg-num">Monto</th><th>Cerrada</th><th>Responsable</th></tr></thead>
                      <tbody>
                        {closed.map((d) => {
                          const et = etapaDeOportunidad(d.stage_id, stages ?? []);
                          return (
                            <tr key={d.deal_id} className="fila-link" onClick={() => router.push(`/panel/crm/oportunidades/${d.deal_id}`)}>
                              <td><Link href={`/panel/crm/oportunidades/${d.deal_id}`} onClick={(e) => e.stopPropagation()}>{d.title}</Link></td>
                              <td>{et.kind === "open" ? "—" : (
                                <span className={`badge ${et.kind === "won" ? "badge-success" : "badge-danger"}`}>{RESULTADO_LABEL[et.kind]}</span>
                              )}</td>
                              <td className="cfg-num">{formatUsd(d.amount)}</td>
                              <td>{formatFecha(d.closed_at!.slice(0, 10))}</td>
                              <td>{d.owner_name}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </details>
              )}
            </>
          )}
        </section>
      )}

      <ContactFormModal open={contactOpen} contact={editing as unknown as Contact | null} hidePrimary={!contactStore}
        onClose={() => setContactOpen(false)} onSave={onSave}
        extra={stores.length > 0 && (
          <div style={{ marginTop: "10px" }}>
            <Select label="Sucursal del contacto" value={contactStore} placeholder="Sede (sin sucursal)" onChange={setContactStore}
              options={stores.map((s) => ({ value: s.store_id, label: s.name }))} />
          </div>
        )} />
      <NewDealModal open={newDeal} stages={stages ?? []} clients={allClients ?? []} users={users ?? []} canPickOwner={manager}
        myId={profile?.id ?? ""} initialClientId={createdClientId ?? clientId}
        onClose={() => { setNewDeal(false); setCreatedClientId(undefined); }}
        onCreated={(id) => { setNewDeal(false); deals.refetch(); router.push(`/panel/crm/oportunidades/${id}`); }}
        onNewClient={() => setNewClient(true)} />
      <NewClientModal open={newClient} onClose={() => setNewClient(false)}
        onCreated={async (id) => { setNewClient(false); await refetchClients(); setCreatedClientId(id); }} />
    </>
  );
}

export default function ClienteFichaPage() {
  return <Suspense fallback={<DetailSkeleton back="Clientes" />}><FichaInner /></Suspense>;
}
