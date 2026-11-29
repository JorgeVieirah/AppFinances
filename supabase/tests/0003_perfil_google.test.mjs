import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
`);
for (const f of ['0001_familia.sql', '0002_cartoes_parcelas.sql', '0003_perfil_google.sql']) {
  const sql = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8');
  await db.exec(sql); await db.exec(sql);
}
let ok = 0, fail = 0;
const check = (c, m) => { if (c) { ok++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
const casos = [
  ['00000000-0000-0000-0000-000000000001', 'ana@x.com', { nome: 'Ana' }, 'Ana', 'cadastro por e-mail usa "nome"'],
  ['00000000-0000-0000-0000-000000000002', 'jorge@gmail.com', { full_name: 'Jorge Vieira', name: 'Jorge V' }, 'Jorge Vieira', 'login Google usa full_name'],
  ['00000000-0000-0000-0000-000000000003', 'lu@gmail.com', { name: 'Lucas' }, 'Lucas', 'sem full_name usa name'],
  ['00000000-0000-0000-0000-000000000004', 'semnome@x.com', {}, 'semnome', 'sem nome usa o começo do e-mail'],
  ['00000000-0000-0000-0000-000000000005', 'x@x.com', { full_name: 'N'.repeat(80) }, 'N'.repeat(60), 'nome longo é cortado em 60 letras'],
];
console.log('Perfil a partir do Google');
for (const [id, email, meta, esperado, msg] of casos) {
  await db.query('insert into auth.users values ($1,$2,$3)', [id, email, meta]);
  const r = (await db.query('select nome from perfis where id=$1', [id])).rows[0];
  check(r?.nome === esperado, `${msg} (${r?.nome?.slice(0, 20)})`);
}
console.log(`\n${ok} ok, ${fail} falhas`);
process.exit(fail ? 1 : 0);
