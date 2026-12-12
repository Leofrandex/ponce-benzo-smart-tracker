// OBSOLETO desde la migracion 2026-12-09-fase2-01a-permisos.sql: las cuentas se crean y
// editan desde el hub (Configuracion -> Usuarios, RPC admin_set_user_permissions). Este script
// no escribe account_type/perm_*/can_report_adhoc ni sincroniza user_modules (spec Fase 2 §4.3):
// un alta nueva falla (account_type not null) y un upsert sobre una cuenta existente le cambia
// role sin sus permisos. No usar.
//
// tools/alta-usuario.ts
//
// Alta idempotente de UNA cuenta (Auth + public.users) con contrasena temporal generada.
// La contrasena se guarda en tools/vendedores.secret.json (gitignored); no se imprime.
// Recordar agregar la persona a tools/vendedores.json para que la ingesta la conozca.
//
//   npx tsx tools/alta-usuario.ts --email x@ponce-benzo.com --name "Nombre" --role admin            # dry-run
//   npx tsx tools/alta-usuario.ts --email x@ponce-benzo.com --name "Nombre" --role admin --commit
import * as path from "path";
import * as fs from "fs";
import { randomBytes } from "crypto";
import { makeServiceClient } from "./ingesta/supabase";

const ROLES = ["admin", "vendedor", "merchandiser", "colaborador"] as const;
const SECRET_PATH = path.join(__dirname, "vendedores.secret.json");

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

// Sin caracteres ambiguos (0/O, 1/l/I) para dictarla por telefono.
function tempPassword(): string {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  return Array.from(randomBytes(12), (b) => abc[b % abc.length]).join("");
}

async function main() {
  const email = arg("email")?.toLowerCase();
  const fullName = arg("name");
  const role = arg("role") as (typeof ROLES)[number] | undefined;
  if (!email || !fullName || !role || !ROLES.includes(role)) {
    throw new Error(`Uso: --email <correo> --name "<nombre>" --role ${ROLES.join("|")} [--commit]`);
  }
  const commit = process.argv.includes("--commit");
  console.log(`=== Alta ${email} (${role}) — ${commit ? "COMMIT" : "DRY-RUN"} ===`);

  const sb = makeServiceClient();
  let authId: string | null = null;
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    const hit = data.users.find((u) => u.email?.toLowerCase() === email);
    if (hit) { authId = hit.id; break; }
    if (data.users.length < 1000) break;
  }

  if (authId) {
    console.log(`  = auth user ya existe (${authId})`);
  } else if (!commit) {
    console.log("  ~ crearia el auth user");
    return;
  } else {
    const secrets: Record<string, string> = JSON.parse(fs.readFileSync(SECRET_PATH, "utf8"));
    const password = secrets[email] ?? tempPassword();
    secrets[email] = password;
    fs.writeFileSync(SECRET_PATH, JSON.stringify(secrets, null, 2) + "\n");
    const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw new Error(`createUser: ${error.message}`);
    authId = data.user!.id;
    console.log(`  + auth user creado (${authId}); contrasena en vendedores.secret.json`);
  }
  if (!commit) return;

  const { error } = await sb.from("users").upsert(
    { id: authId, full_name: fullName, email, role, supervisor_id: null, active: true, is_supervisor: false },
    { onConflict: "id" },
  );
  if (error) throw new Error(`upsert users: ${error.message}`);
  console.log(`✓ Perfil listo: ${fullName} <${email}> rol=${role}`);
}

main().catch((e) => { console.error(`✗ ${e.message}`); process.exit(1); });
