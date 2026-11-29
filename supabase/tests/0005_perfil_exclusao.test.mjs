import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
  alter default privileges in schema public revoke all on tables from public, anon, authenticated;
  revoke all on schema public from public;
`);
const MIG = ['0001_familia.sql', '0002_cartoes_parcelas.sql', '0003_perfil_google.sql', '0004_permissoes.sql', '0005_perfil_e_exclusao.sql'];
for (const f of MIG) { const s = readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8'); await db.exec(s); await db.exec(s); }
await db.exec(`revoke all on all tables in schema public from public;`);

let ok = 0, fail = 0;
const check = (c, m) => { if (c) { ok++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
async function as(u, sql, p = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${u}',false); set role authenticated;`);
  try { return await db.query(sql, p); } finally { await db.exec('reset role'); }
}
async function erro(u, sql, p, m) {
  try { await as(u, sql, p); check(false, m + ' (deveria falhar)'); return ''; }
  catch (e) { check(true, m + ' → ' + e.message.split('\n')[0]); return e.message; }
}
const U = { jorge: '00000000-0000-0000-0000-00000000000a', ana: '00000000-0000-0000-0000-00000000000b', eva: '00000000-0000-0000-0000-00000000000e' };
await db.query(`insert into auth.users values ($1,'jorge@gmail.com',$2)`, [U.jorge, { full_name: 'Jorge Vieira' }]);
await db.query(`insert into auth.users values ($1,'ana@x.com',$2)`, [U.ana, { nome: 'Ana' }]);
await db.query(`insert into auth.users values ($1,'eva@x.com','{}')`, [U.eva]);

console.log('Perfil');
const pj = (await as(U.jorge, `select nome, cor, configurado from perfis where id=$1`, [U.jorge])).rows[0];
check(pj.nome === 'Jorge' && pj.cor === null && pj.configurado === false, 'Google vira só o primeiro nome e ainda não configurado');
await as(U.jorge, `update perfis set nome='Jorginho', cor='#D9925B', configurado=true where id=$1`, [U.jorge]);
check((await as(U.jorge, `select nome from perfis where id=$1`, [U.jorge])).rows[0].nome === 'Jorginho', 'pessoa muda o próprio nome/apelido e a cor');
const outro = await as(U.ana, `update perfis set nome='X' where id=$1`, [U.jorge]);
check(outro.affectedRows === 0, 'ninguém muda o perfil de outra pessoa');
await erro(U.jorge, `update perfis set cor='vermelho' where id=$1`, [U.jorge], 'cor precisa ser #RRGGBB');

console.log('Excluir conta');
const f = (await as(U.jorge, `select * from criar_familia('Família LMGV')`)).rows[0];
await as(U.ana, `select entrar_familia($1)`, [f.codigo_convite]);
await as(U.ana, `insert into gastos (familia_id,categoria,valor) values ($1,'Mercado',50)`, [f.id]);
await as(U.ana, `insert into contas_mes (familia_id,nome,categoria,competencia,vencimento,valor) values ($1,'Luz','Energia','2026-11-01','2026-11-10',100)`, [f.id]);
await as(U.ana, `update contas_mes set status='paga' where familia_id=$1`, [f.id]);
const so = (await as(U.jorge, `select * from familias_so_eu_admin() n`)).rows.map((r) => r.n);
check(so.length === 1 && so[0] === 'Família LMGV', 'lista famílias em que sou o único admin');
const msg = await erro(U.jorge, `select excluir_minha_conta()`, [], 'único admin não consegue excluir a conta');
check(msg.includes('UNICO_ADMIN') && msg.includes('Família LMGV'), 'a mensagem diz qual família bloqueia');
check((await as(U.ana, `select * from familias_so_eu_admin()`)).rows.length === 0, 'membro comum não é bloqueado');
await as(U.ana, `select excluir_minha_conta()`);
check((await db.query(`select 1 from auth.users where id=$1`, [U.ana])).rows.length === 0, 'login da Ana apagado');
check((await db.query(`select 1 from perfis where id=$1`, [U.ana])).rows.length === 0, 'perfil (nome) da Ana apagado');
check((await db.query(`select 1 from membros where user_id=$1`, [U.ana])).rows.length === 0, 'Ana saiu de todas as famílias');
const g = (await as(U.jorge, `select user_id from gastos where familia_id=$1`, [f.id])).rows;
check(g.length === 1 && g[0].user_id === null, 'gasto da Ana continua na família como Ex-membro');
const cm = (await as(U.jorge, `select status, pago_por from contas_mes where familia_id=$1`, [f.id])).rows[0];
check(cm.status === 'paga' && cm.pago_por === null, 'conta continua paga, sem o nome de quem pagou');
await as(U.jorge, `update membros set papel='admin' where familia_id=$1 and user_id=$2`, [f.id, U.jorge]);
const k = await as(U.eva, `select entrar_familia($1)`, [f.codigo_convite]);
await as(U.jorge, `update membros set papel='admin' where familia_id=$1 and user_id=$2`, [f.id, U.eva]);
await as(U.jorge, `select excluir_minha_conta()`);
const fam = (await db.query(`select criado_por from familias where id=$1`, [f.id])).rows[0];
check(fam && fam.criado_por === null, 'quem criou a família pode sair se houver outro admin (família continua)');
await erro(U.eva, `delete from auth.users where id=$1`, [U.eva], 'ninguém apaga login direto (só pela RPC)');

console.log(`\n${ok} ok, ${fail} falhas`);
process.exit(fail ? 1 : 0);
