/**
 * Copies the master data of one HRLPS database into a new, empty one:
 * hospital, branches, departments, staff accounts, suppliers, medicines,
 * lab tests, services, notification templates and role permissions.
 *
 * Patients, visits, bills, prescriptions, stock movements and audit logs are
 * NOT copied. Use it to start a live server with your price lists and staff
 * but without test patients and test bills.
 *
 *   On the computer that has the data:
 *     npm run catalog:export -- catalog.json
 *   On the new server (empty database, after migrations):
 *     NEW_OWNER_PASSWORD=... node dist/scripts/catalog-transfer.js import /data/catalog.json
 *
 * The export file contains staff password hashes. Delete it after the import.
 */
import fs from 'fs';
import bcrypt from 'bcrypt';
import prisma from '../config/db';

const FORMAT = 'hrlps-catalog-v1';
const MIN_OWNER_PASSWORD = 12;

// Order matters: a table is listed after the tables it points to.
const MODELS = [
  'hospital',
  'branch',
  'department',
  'supplier',
  'user',
  'medicine',
  'service',
  // After service: every lab test points to the service it is billed as.
  'labTest',
  'notificationTemplate',
  'permission',
  'rolePermission',
] as const;
type ModelName = (typeof MODELS)[number];
type Row = Record<string, unknown>;
type ExportFile = { format: string; exportedAt: string; data: Record<ModelName, Row[]> };

// Passwords that must never reach a live server.
const WEAK_PASSWORDS = ['admin123', 'password', 'password123', '123456', '12345678', 'admin', 'doctor123', 'reception123'];

function table(db: unknown, model: ModelName) {
  return (db as Record<string, any>)[model];
}

async function exportCatalog(file: string) {
  const data = {} as Record<ModelName, Row[]>;
  for (const model of MODELS) {
    data[model] = await table(prisma, model).findMany();
  }
  // One-time password reset links are not carried over.
  data.user = data.user.map((u) => ({ ...u, resetToken: null, resetTokenExpiry: null }));

  const payload: ExportFile = { format: FORMAT, exportedAt: new Date().toISOString(), data };
  fs.writeFileSync(file, JSON.stringify(payload, null, 2));

  console.log(`Exported to ${file}:`);
  for (const model of MODELS) console.log(`  ${model.padEnd(22)} ${data[model].length}`);
  console.log('\nNot exported: patients, visits, bills, prescriptions, stock movements, audit logs.');
  console.log('This file contains staff password hashes. Delete it after the import.');
}

async function importCatalog(file: string) {
  const newOwnerPassword = process.env.NEW_OWNER_PASSWORD || '';
  if (newOwnerPassword.length < MIN_OWNER_PASSWORD) {
    throw new Error(
      `Set NEW_OWNER_PASSWORD (at least ${MIN_OWNER_PASSWORD} characters). It becomes the password of every owner account on this server.`
    );
  }

  const payload = JSON.parse(fs.readFileSync(file, 'utf8')) as ExportFile;
  if (payload.format !== FORMAT || !payload.data) {
    throw new Error(`${file} is not an HRLPS catalog export.`);
  }
  for (const model of MODELS) {
    if (!Array.isArray(payload.data[model])) throw new Error(`${file} has no "${model}" list.`);
  }

  const [hospitals, users, patients] = await Promise.all([
    prisma.hospital.count(),
    prisma.user.count(),
    prisma.patient.count(),
  ]);
  if (hospitals + users + patients > 0) {
    throw new Error(
      'This database is not empty (it already has a hospital, users or patients). The import only runs on a new, empty database.'
    );
  }

  const ownerHash = await bcrypt.hash(newOwnerPassword, await bcrypt.genSalt(10));
  const data = payload.data;

  await prisma.$transaction(
    async (tx) => {
      for (const model of MODELS) {
        let rows = data[model];
        if (rows.length === 0) continue;
        if (model === 'department') {
          // Heads of department are staff, who are inserted later.
          rows = rows.map((d) => ({ ...d, headDoctorId: null }));
        }
        if (model === 'user') {
          rows = rows.map((u) => (u.role === 'SUPER_ADMIN' ? { ...u, passwordHash: ownerHash } : u));
        }
        await table(tx, model).createMany({ data: rows });
        if (model === 'user') {
          for (const d of data.department) {
            if (d.headDoctorId) {
              await tx.department.update({
                where: { id: d.id as string },
                data: { headDoctorId: d.headDoctorId as string },
              });
            }
          }
        }
      }
    },
    { timeout: 120_000, maxWait: 20_000 }
  );

  console.log('Imported:');
  for (const model of MODELS) console.log(`  ${model.padEnd(22)} ${data[model].length}`);

  const owners = data.user.filter((u) => u.role === 'SUPER_ADMIN').map((u) => u.username);
  console.log(`\nOwner account(s) now use NEW_OWNER_PASSWORD: ${owners.join(', ') || '(none found)'}`);

  const weak: string[] = [];
  for (const u of data.user) {
    if (u.role === 'SUPER_ADMIN' || u.isDeleted) continue;
    const candidates = [...WEAK_PASSWORDS, String(u.username), `${u.username}123`];
    for (const candidate of candidates) {
      if (await bcrypt.compare(candidate, String(u.passwordHash))) {
        weak.push(String(u.username));
        break;
      }
    }
  }
  if (weak.length > 0) {
    console.log('\nWARNING: these staff accounts still have an easy-to-guess password.');
    console.log('Reset them from Owner / Admin > Staff before anyone uses this server:');
    console.log(`  ${weak.join(', ')}`);
  }
  console.log('\nNext: run "node dist/rbac/seed-rbac.js", then delete the export file.');
}

async function main() {
  const [mode, file] = process.argv.slice(2);
  if ((mode !== 'export' && mode !== 'import') || !file) {
    console.log('Usage: catalog-transfer <export|import> <file.json>');
    process.exitCode = 1;
    return;
  }
  if (mode === 'export') await exportCatalog(file);
  else await importCatalog(file);
}

main()
  .catch((err) => {
    console.error(`\nFailed: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
