"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { useSupabaseQuery } from "@/app/lib/hooks/useSupabaseQuery";
import { fetchClientContacts, fetchClientStores, fetchDealContacts, fetchDealProducts, fetchDealStores } from "@/app/lib/crm/queries";
import { addDealProduct, addDealStore, removeDealContact, removeDealProduct, removeDealStore, setDealContact } from "@/app/lib/crm/mutations";
import { fetchCatalog, lineSuggestions } from "@/app/lib/queries/products";
import { CONTACT_ROLE_LABEL, type ContactRole } from "@/app/lib/crm/types";
import { Select } from "@/app/components/ui/Select";
import SectionError from "@/app/components/ui/SectionError";

const ROLES = Object.keys(CONTACT_ROLE_LABEL) as ContactRole[];

function Chip({ label, onRemove, readOnly }: { label: string; onRemove: () => void; readOnly: boolean }) {
  return (
    <span className="badge" style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
      {label}
      {!readOnly && <button type="button" aria-label={`Quitar ${label}`} onClick={onRemove} style={{ border: "none", background: "none", cursor: "pointer", padding: 0, display: "flex" }}><X size={12} /></button>}
    </span>
  );
}

export function DealRelations({ dealId, clientId, readOnly }: { dealId: string; clientId: string; readOnly: boolean }) {
  const contacts = useSupabaseQuery(() => fetchDealContacts(dealId), [dealId], "deal:contacts");
  const products = useSupabaseQuery(() => fetchDealProducts(dealId), [dealId], "deal:products");
  const stores = useSupabaseQuery(() => fetchDealStores(dealId), [dealId], "deal:stores");
  const clientContacts = useSupabaseQuery(() => fetchClientContacts(clientId), [clientId], "client:contacts");
  const clientStores = useSupabaseQuery(() => fetchClientStores(clientId), [clientId], "client:stores");
  const catalog = useSupabaseQuery(fetchCatalog, [], "catalog");

  const [contactId, setContactId] = useState("");
  const [role, setRole] = useState<ContactRole | "">("");
  const [productOrLine, setProductOrLine] = useState("");
  const [storeId, setStoreId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const run = async (p: Promise<{ error: string | null }>, refetch: () => Promise<void>) => {
    setError(null);
    const { error: e } = await p;
    if (e) setError(e); else await refetch();
  };

  const err = contacts.error ?? products.error ?? stores.error;
  if (err) return <SectionError what="los datos de la oportunidad" detail={err} compact onRetry={() => { contacts.refetch(); products.refetch(); stores.refetch(); }} />;

  const active = (catalog.data ?? []).filter((p) => p.active);
  // Un valor "linea:<nombre>" es una línea; cualquier otro es un product_id.
  const productOptions = [
    ...lineSuggestions(active).map((l) => ({ value: `linea:${l}`, label: `Línea: ${l}` })),
    ...active.map((p) => ({ value: p.product_id, label: p.name })),
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <section>
        <h2 className="section-title">Contactos</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", margin: "8px 0" }}>
          {(contacts.data ?? []).map((c) => (
            <Chip key={c.contact_id} readOnly={readOnly} label={`${c.full_name} · ${CONTACT_ROLE_LABEL[c.role]}`}
              onRemove={() => run(removeDealContact(dealId, c.contact_id), contacts.refetch)} />
          ))}
          {(contacts.data ?? []).length === 0 && <span className="text-muted text-sm">Sin contactos.</span>}
        </div>
        {!readOnly && (
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "flex-end" }}>
            <Select label="Contacto" value={contactId} placeholder="Elige" onChange={setContactId}
              options={(clientContacts.data ?? []).map((c) => ({ value: c.contact_id, label: c.role_title ? `${c.full_name} (${c.role_title})` : c.full_name }))} />
            <Select label="Rol" value={role} placeholder="Elige" onChange={(v) => setRole(v as ContactRole)}
              options={ROLES.map((r) => ({ value: r, label: CONTACT_ROLE_LABEL[r] }))} />
            <button type="button" className="btn btn-secondary btn-sm" disabled={!contactId || !role}
              onClick={() => run(setDealContact(dealId, contactId, role as ContactRole), contacts.refetch).then(() => { setContactId(""); setRole(""); })}>
              Agregar
            </button>
          </div>
        )}
      </section>

      <section>
        <h2 className="section-title">Productos o líneas</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", margin: "8px 0" }}>
          {(products.data ?? []).map((p) => (
            <Chip key={p.deal_product_id} readOnly={readOnly} label={p.label} onRemove={() => run(removeDealProduct(p.deal_product_id), products.refetch)} />
          ))}
          {(products.data ?? []).length === 0 && <span className="text-muted text-sm">Sin productos.</span>}
        </div>
        {!readOnly && (
          <div style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
            <Select label="Producto o línea" value={productOrLine} placeholder="Elige" onChange={setProductOrLine} options={productOptions} />
            <button type="button" className="btn btn-secondary btn-sm" disabled={!productOrLine}
              onClick={() => run(addDealProduct(dealId, productOrLine.startsWith("linea:") ? { line: productOrLine.slice(6) } : { product_id: productOrLine }), products.refetch).then(() => setProductOrLine(""))}>
              Agregar
            </button>
          </div>
        )}
      </section>

      <section>
        <h2 className="section-title">Sucursales en juego</h2>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", margin: "8px 0" }}>
          {(stores.data ?? []).map((s) => (
            <Chip key={s.store_id} readOnly={readOnly} label={s.name} onRemove={() => run(removeDealStore(dealId, s.store_id), stores.refetch)} />
          ))}
          {(stores.data ?? []).length === 0 && <span className="text-muted text-sm">Ninguna (opcional).</span>}
        </div>
        {!readOnly && (clientStores.data ?? []).length > 0 && (
          <div style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
            <Select label="Sucursal" value={storeId} placeholder="Elige" onChange={setStoreId}
              options={(clientStores.data ?? []).map((s) => ({ value: s.store_id, label: s.name }))} />
            <button type="button" className="btn btn-secondary btn-sm" disabled={!storeId}
              onClick={() => run(addDealStore(dealId, storeId), stores.refetch).then(() => setStoreId(""))}>Agregar</button>
          </div>
        )}
      </section>

      {error && <p role="alert" style={{ color: "var(--danger)", fontSize: "var(--text-sm)" }}>{error}</p>}
    </div>
  );
}
