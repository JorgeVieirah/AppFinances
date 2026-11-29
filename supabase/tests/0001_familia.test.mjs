import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
const MIGRATIONS = ['0001_familia.sql', '0002_cartoes_parcelas.sql', '0003_perfil_google.sql', '0004_permissoes.sql']
  .map((f) => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8'));

// Simula o ambiente do Supabase
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
`);
// Como num Supabase novo: nenhuma tabela liberada por padrão; só valem os GRANTs da 0004
await db.exec(`alter default privileges in schema public revoke all on tables from public, anon, authenticated;
  revoke all on schema public from public; grant usage on schema public to anon;`);
for (const m of MIGRATIONS) await db.exec(m);
for (const m of MIGRATIONS) await db.exec(m); // idempotente?
await db.exec(`revoke all on all tables in schema public from public;`);

const U = {
  ana:   '00000000-0000-0000-0000-00000000000a',
  bruno: '00000000-0000-0000-0000-00000000000b',
  caio:  '00000000-0000-0000-0000-00000000000c',
  eva:   '00000000-0000-0000-0000-00000000000e', // de fora
};
for (const [nome, id] of Object.entries(U)) {
  await db.query(`insert into auth.users values ($1, $2, $3)`, [id, `${nome}@x.com`, { nome: nome.toUpperCase() }]);
}

let ok = 0, fail = 0;
const check = (cond, msg) => { if (cond) { ok++; console.log('  ✓', msg); } else { fail++; console.log('  ✗', msg); } };

async function as(user, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user}', false); set role authenticated;`);
  try { return await db.query(sql, params); }
  finally { await db.exec('reset role'); }
}
async function expectErr(user, sql, params, msg) {
  try { await as(user, sql, params); check(false, msg + ' (deveria falhar)'); }
  catch (e) { check(true, msg + ' → ' + e.message.split('\n')[0]); }
}

console.log('Permissões das tabelas (0004)');
{
  const anonVe = await db.query(`select has_table_privilege('anon','public.perfis','select') a`);
  check(anonVe.rows[0].a === false, 'sem login (anon) não lê perfis');
  const r = await db.query(`select has_table_privilege('authenticated','public.faturas','insert') i, has_table_privilege('authenticated','public.faturas','select') s`);
  check(r.rows[0].i === false && r.rows[0].s === true, 'faturas: logado só lê (pagar é pela RPC)');
}

console.log('Perfis');
const p = await db.query('select nome from perfis order by nome');
check(p.rows.length === 4 && p.rows[0].nome === 'ANA', 'trigger criou perfis com nome do metadata');

console.log('Família e convite');
const f = (await as(U.ana, `select * from criar_familia('Família Vieira')`)).rows[0];
check(f.codigo_convite.length === 8, 'criar_familia retorna código ' + f.codigo_convite);
check((await as(U.ana, `select meu_papel($1) p`, [f.id])).rows[0].p === 'admin', 'criadora é admin');
await as(U.bruno, `select entrar_familia($1)`, [f.codigo_convite.toLowerCase()]);
await as(U.caio, `select entrar_familia($1)`, [f.codigo_convite]);
await as(U.caio, `select entrar_familia($1)`, [f.codigo_convite]); // repetido não quebra
await expectErr(U.eva, `select entrar_familia('XXXXXXXX')`, [], 'código inválido é recusado');
check((await as(U.eva, `select * from familias`)).rows.length === 0, 'Eva (de fora) não vê a família');
check((await as(U.eva, `select * from membros`)).rows.length === 0, 'Eva não vê membros');
check((await as(U.bruno, `select * from perfis`)).rows.length === 3, 'Bruno vê perfis só da família (3)');
await expectErr(U.eva, `insert into membros values ($1, $2, 'admin')`, [f.id, U.eva], 'Eva não se insere direto em membros');

console.log('Papéis');
await as(U.ana, `update membros set papel='leitor' where familia_id=$1 and user_id=$2`, [f.id, U.caio]);
check((await as(U.caio, `select meu_papel($1) p`, [f.id])).rows[0].p === 'leitor', 'admin muda Caio para leitor');
const r1 = await as(U.bruno, `update membros set papel='admin' where familia_id=$1 and user_id=$2`, [f.id, U.bruno]);
check(r1.affectedRows === 0, 'membro comum não se promove a admin');
await expectErr(U.ana, `delete from membros where familia_id=$1 and user_id=$2`, [f.id, U.ana], 'última admin não pode sair');
await expectErr(U.ana, `update membros set papel='membro' where familia_id=$1 and user_id=$2`, [f.id, U.ana], 'última admin não pode se rebaixar');
await expectErr(U.bruno, `select novo_codigo_convite($1)`, [f.id], 'membro não troca código');
const novo = (await as(U.ana, `select novo_codigo_convite($1) c`, [f.id])).rows[0].c;
check(novo !== f.codigo_convite, 'admin troca código');

console.log('Contas fixas e do mês');
await as(U.bruno, `insert into contas (familia_id, nome, categoria, valor_previsto, dia_vencimento) values
  ($1,'Energia','Moradia',180.5,10), ($1,'Aluguel','Moradia',1200,31), ($1,'Água','Moradia',90,5)`, [f.id]);
await expectErr(U.caio, `insert into contas (familia_id, nome, valor_previsto, dia_vencimento) values ($1,'X',1,1)`, [f.id], 'leitor não cria conta');
await expectErr(U.eva, `insert into contas (familia_id, nome, valor_previsto, dia_vencimento) values ($1,'X',1,1)`, [f.id], 'Eva não cria conta');
const comp = new Date(); const compISO = `${comp.getFullYear()}-${String(comp.getMonth()+1).padStart(2,'0')}-01`;
const g1 = (await as(U.caio, `select gerar_contas_mes($1, $2) n`, [f.id, compISO])).rows[0].n;
const g2 = (await as(U.caio, `select gerar_contas_mes($1, $2) n`, [f.id, compISO])).rows[0].n;
check(g1 === 3 && g2 === 0, `gerar_contas_mes cria 3 e é idempotente (${g1}, ${g2})`);
const g0 = (await as(U.ana, `select gerar_contas_mes($1, '2020-01-01') n`, [f.id])).rows[0].n;
check(g0 === 0, 'não gera contas para meses antes da conta existir');
await expectErr(U.eva, `select gerar_contas_mes($1, $2)`, [f.id, compISO], 'Eva não gera contas');
// vencimento dia 31 em fevereiro
await as(U.ana, `update contas set criado_em='2026-01-15' where familia_id=$1`, [f.id]);
await as(U.ana, `select gerar_contas_mes($1, '2027-02-01')`, [f.id]);
const fev = (await as(U.ana, `select vencimento::text v from contas_mes where nome='Aluguel' and competencia='2027-02-01'`)).rows[0].v;
check(fev === '2027-02-28', 'dia 31 vira último dia em fevereiro: ' + fev);

const energia = (await as(U.bruno, `select id from contas_mes where nome='Energia' and competencia=$1`, [compISO])).rows[0].id;
await as(U.bruno, `update contas_mes set status='paga', valor=203.17, pago_por=$2 where id=$1`, [energia, U.eva]);
const pg = (await as(U.ana, `select status, pago_por, pago_em is not null tem, valor::text from contas_mes where id=$1`, [energia])).rows[0];
check(pg.status === 'paga' && pg.pago_por === U.bruno && pg.tem, 'pago_por/pago_em preenchidos pelo banco (não dá pra forjar)');
check(pg.valor === '203.17', 'valor real do mês pode diferir do previsto');
const lu = await as(U.caio, `update contas_mes set status='pendente' where id=$1`, [energia]);
check(lu.affectedRows === 0, 'leitor não altera status');
await as(U.bruno, `update contas_mes set status='pendente' where id=$1`, [energia]);
const pd = (await as(U.ana, `select pago_por, pago_em from contas_mes where id=$1`, [energia])).rows[0];
check(pd.pago_por === null && pd.pago_em === null, 'desfazer pagamento limpa pago_por/pago_em');
await as(U.ana, `insert into contas_mes (familia_id, nome, categoria, competencia, vencimento, valor) values ($1,'IPVA','Transporte',$2,$2,850)`, [f.id, compISO]);
check((await as(U.caio, `select count(*)::int n from contas_mes where competencia=$1`, [compISO])).rows[0].n === 4, 'conta avulsa adicionada (4 no mês)');

console.log('Gastos');
await as(U.bruno, `insert into gastos (familia_id, categoria, valor, descricao) values ($1,'Mercado',250,'feira')`, [f.id]);
await expectErr(U.bruno, `insert into gastos (familia_id, user_id, categoria, valor) values ($1,$2,'X',1)`, [f.id, U.ana], 'não registra gasto em nome de outro');
await expectErr(U.caio, `insert into gastos (familia_id, categoria, valor) values ($1,'X',1)`, [f.id], 'leitor não registra gasto');
check((await as(U.caio, `select count(*)::int n from gastos`)).rows[0].n === 1, 'leitor vê os gastos');
check((await as(U.eva, `select count(*)::int n from gastos`)).rows[0].n === 0, 'Eva não vê gastos');
await as(U.ana, `insert into gastos (familia_id, categoria, valor) values ($1,'Farmácia',40)`, [f.id]);
const dB = await as(U.bruno, `delete from gastos where categoria='Farmácia'`);
check(dB.affectedRows === 0, 'membro não apaga gasto de outro');
const dA = await as(U.ana, `delete from gastos where categoria='Mercado'`);
check(dA.affectedRows === 1, 'admin apaga gasto de qualquer um');

console.log('Saída e exclusão');
const sai = await as(U.caio, `delete from membros where familia_id=$1 and user_id=$2`, [f.id, U.caio]);
check(sai.affectedRows === 1, 'membro pode sair da família');
const del = await as(U.ana, `delete from familias where id=$1`, [f.id]);
check(del.affectedRows === 1, 'admin exclui família (cascata não esbarra na regra do admin)');
check((await db.query('select count(*)::int n from contas_mes')).rows[0].n === 0, 'cascata limpou contas_mes');

console.log(`\n${ok} ok, ${fail} falhas`);
process.exit(fail ? 1 : 0);
