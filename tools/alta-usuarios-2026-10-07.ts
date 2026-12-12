// OBSOLETO desde la migracion 2026-12-09-fase2-01a-permisos.sql: las cuentas se crean y
// editan desde el hub (Configuracion -> Usuarios, RPC admin_set_user_permissions). Este script
// no escribe account_type/perm_*/can_report_adhoc ni sincroniza user_modules (spec Fase 2 §4.3):
// un alta nueva falla (account_type not null) y un upsert sobre una cuenta existente le cambia
// role sin sus permisos. No usar.
//
// tools/alta-usuarios-2026-10-07.ts
//
// Altas del 7-oct-2026 (pedido de Diego):
//   1. María Rodríguez (aliadocomercialcaracas@) — ya existia como vendedor: se le asigna LOCATEL.
//   2. Donovan Aponte (daponte@) reemplaza a Milagros Fernández (mfernandez@): hereda sus
//      clientes, sus subordinados (supervisor_id) y sus tareas ABIERTAS. Las resueltas quedan
//      con Milagros como historia. Milagros queda inactiva y con el login bloqueado (ban).
//   3. Tres mercaderistas nuevos (correos gmail), bajo Donovan, todavia sin ruta.
//
// Idempotente. Las contrasenas temporales se generan solo para cuentas nuevas y se guardan
// en tools/vendedores.secret.json (gitignored).
//
//   npx tsx tools/alta-usuarios-2026-10-07.ts            # dry-run, no escribe
//   npx tsx tools/alta-usuarios-2026-10-07.ts --commit   # aplica en produccion
import * as path from "path";
import * as fs from "fs";
import { randomBytes } from "crypto";
import { makeServiceClient } from "./ingesta/supabase";

const OLD = "mfernandez@ponce-benzo.com";
const NEW = "daponte@ponce-benzo.com";
const MARIA = "aliadocomercialcaracas@ponce-benzo.com";

const ALTAS = [
  { email: NEW, full_name: "Donovan Aponte", role: "vendedor", supervisor_email: "raponte@ponce-benzo.com" },
  { email: "eugeniointel@gmail.com", full_name: "Eugenio", role: "merchandiser", supervisor_email: NEW },
  { email: "danielperazavillegas@gmail.com", full_name: "Daniel Peraza Villegas", role: "merchandiser", supervisor_email: NEW },
  { email: "carlosalfonsofaria@gmail.com", full_name: "Carlos Alfonso Faria", role: "merchandiser", supervisor_email: NEW },
] as const;

const SECRET_PATH = path.join(__dirname, "vendedores.secret.json");

// Sin caracteres ambiguos (0/O, 1/l/I) para dictarla por telefono.
function tempPassword(): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(12), (b) => abc[b % abc.length]).join("");
}

async function main() {
  const commit = process.argv.includes("--commit");
  console.log(`=== Altas 2026-10-07 — ${commit ? "COMMIT" : "DRY-RUN"} ===`);
  const sb = makeServiceClient();
  const secrets: Record<string, string> = JSON.parse(fs.readFileSync(SECRET_PATH, "utf8"));

  const authByEmail = new Map<string, string>();
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    for (const u of data.users) if (u.email) authByEmail.set(u.email.toLowerCase(), u.id);
    if (data.users.length < 1000) break;
  }
  const idOf = (email: string) => {
    const id = authByEmail.get(email.toLowerCase());
    if (!id) throw new Error(`No existe auth user ${email}`);
    return id;
  };

  // 1. Auth users + perfiles (Donovan primero: los mercaderistas cuelgan de el).
  for (const a of ALTAS) {
    if (authByEmail.has(a.email)) {
      console.log(`  = auth ya existe: ${a.email}`);
    } else if (!commit) {
      console.log(`  ~ crearia auth: ${a.email} (${a.role})`);
      continue;
    } else {
      const password = secrets[a.email] ?? tempPassword();
      secrets[a.email] = password;
      fs.writeFileSync(SECRET_PATH, JSON.stringify(secrets, null, 2) + "\n");
      const { data, error } = await sb.auth.admin.createUser({ email: a.email, password, email_confirm: true });
      if (error) throw new Error(`createUser ${a.email}: ${error.message}`);
      authByEmail.set(a.email, data.user!.id);
      console.log(`  + auth creado: ${a.email}`);
    }
    if (!commit) continue;
    const { error } = await sb.from("users").upsert(
      {
        id: idOf(a.email), full_name: a.full_name, email: a.email, role: a.role,
        supervisor_id: idOf(a.supervisor_email), active: true, is_supervisor: false,
      },
      { onConflict: "id" },
    );
    if (error) throw new Error(`upsert users ${a.email}: ${error.message}`);
    console.log(`  ✓ perfil: ${a.full_name} <${a.email}> ${a.role}`);
  }
  if (!commit) { console.log("Dry-run: no se escribio nada."); return; }

  const oldId = idOf(OLD);
  const newId = idOf(NEW);

  // 2. LOCATEL para María.
  const { data: locatel, error: eLoc } = await sb.from("clients").select("client_id").eq("name", "LOCATEL").single();
  if (eLoc) throw new Error(`LOCATEL: ${eLoc.message}`);
  {
    const { error } = await sb.from("client_assignments")
      .upsert({ user_id: idOf(MARIA), client_id: locatel.client_id }, { onConflict: "user_id,client_id", ignoreDuplicates: true });
    if (error) throw new Error(`asignar LOCATEL: ${error.message}`);
    console.log("  ✓ LOCATEL asignado a María Rodríguez");
  }

  // 3. Traspaso Milagros -> Donovan.
  const { data: oldAssign, error: eA } = await sb.from("client_assignments").select("client_id").eq("user_id", oldId);
  if (eA) throw new Error(`leer asignaciones: ${eA.message}`);
  if (oldAssign.length) {
    const { error } = await sb.from("client_assignments")
      .upsert(oldAssign.map((r) => ({ user_id: newId, client_id: r.client_id })), { onConflict: "user_id,client_id", ignoreDuplicates: true });
    if (error) throw new Error(`copiar asignaciones: ${error.message}`);
    const { error: eDel } = await sb.from("client_assignments").delete().eq("user_id", oldId);
    if (eDel) throw new Error(`borrar asignaciones de Milagros: ${eDel.message}`);
  }
  console.log(`  ✓ ${oldAssign.length} clientes pasan a Donovan`);

  const { data: subs, error: eS } = await sb.from("users").update({ supervisor_id: newId }).eq("supervisor_id", oldId).select("email");
  if (eS) throw new Error(`supervisor_id: ${eS.message}`);
  console.log(`  ✓ ${subs.length} personas ahora reportan a Donovan`);

  const { data: tasks, error: eT } = await sb.from("tasks").update({ assignee_user_id: newId })
    .eq("assignee_user_id", oldId).eq("status", "open").select("task_id");
  if (eT) throw new Error(`tareas: ${eT.message}`);
  console.log(`  ✓ ${tasks.length} tareas abiertas pasan a Donovan`);

  const { error: eU } = await sb.from("users").update({ active: false }).eq("id", oldId);
  if (eU) throw new Error(`desactivar Milagros: ${eU.message}`);
  const { error: eB } = await sb.auth.admin.updateUserById(oldId, { ban_duration: "876000h" });
  if (eB) throw new Error(`bloquear login Milagros: ${eB.message}`);
  console.log("  ✓ Milagros inactiva y con login bloqueado (reversible con ban_duration 'none')");
}

main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1); });
