import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

const db = new PGlite();
const dir = new URL('../migrations', import.meta.url).pathname;
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to authenticated, anon;
  grant execute on function auth.uid() to authenticated, anon;
`);
await db.exec(`alter default privileges in schema public revoke all on tables from public, anon, authenticated;
  revoke all on schema public from public;`);
for (const f of ['0001_familia.sql', '0002_cartoes_parcelas.sql', '0003_perfil_google.sql', '0004_permissoes.sql']) {
  const sql = readFileSync(`${dir}/${f}`, 'utf8');
  await db.exec(sql);
  await db.exec(sql); // idempotente
}
await db.exec(`revoke all on all tables in schema public from public;`);

const U = { ana: '00000000-0000-0000-0000-00000000000a', bruno: '00000000-0000-0000-0000-00000000000b', caio: '00000000-0000-0000-0000-00000000000c', eva: '00000000-0000-0000-0000-00000000000e' };
for (const [n, id] of Object.entries(U)) await db.query(`insert into auth.users values ($1,$2,$3)`, [id, `${n}@x.com`, { nome: n }]);

let ok = 0, fail = 0;
const check = (c, m) => { if (c) { ok++; console.log('  ✓', m); } else { fail++; console.log('  ✗', m); } };
async function as(u, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${u}',false); set role authenticated;`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
}
async function expectErr(u, sql, params, m) {
  try { await as(u, sql, params); check(false, m + ' (deveria falhar)'); }
  catch (e) { check(true, m + ' → ' + e.message.split('\n')[0]); }
}
const one = async (u, sql, params) => (await as(u, sql, params)).rows[0];

console.log('Funções de data');
const cf = async (f, v, d) => (await db.query(`select competencia_fatura($1,$2,$3)::text c`, [f, v, d])).rows[0].c;
check(await cf(22, 30, '2026-11-28') === '2026-12-01', 'compra depois do fechamento (22) → fatura de dezembro');
check(await cf(22, 30, '2026-11-20') === '2026-11-01', 'compra antes do fechamento → fatura de novembro');
check(await cf(22, 30, '2026-11-22') === '2026-11-01', 'compra no dia do fechamento → mesma fatura');
check(await cf(3, 10, '2026-11-28') === '2026-12-01', 'fecha 3 / vence 10, compra dia 28 → dezembro');
check(await cf(25, 5, '2026-11-10') === '2026-12-01', 'vence antes de fechar (25/5): fatura vence no mês seguinte');
check(await cf(25, 5, '2026-12-28') === '2027-02-01', 'virada de ano: compra 28/12 → fevereiro');
check((await db.query(`select dia_no_mes('2027-02-01',31)::text d`)).rows[0].d === '2027-02-28', 'dia 31 vira 28 em fevereiro');

console.log('Família e cartões');
const f = await one(U.ana, `select * from criar_familia('Família LMGV')`);
await as(U.bruno, `select entrar_familia($1)`, [f.codigo_convite]);
await as(U.caio, `select entrar_familia($1)`, [f.codigo_convite]);
await as(U.ana, `update membros set papel='leitor' where familia_id=$1 and user_id=$2`, [f.id, U.caio]);
const k1 = await one(U.bruno, `insert into cartoes (familia_id,dono,banco,final,dia_fechamento,dia_vencimento) values ($1,'Jorge','Banco do Norte','4417',22,30) returning *`, [f.id]);
check(k1 && k1.cor === '#5E7466', 'membro cadastra cartão (cor padrão)');
await expectErr(U.caio, `insert into cartoes (familia_id,dono,banco,final,dia_fechamento,dia_vencimento) values ($1,'X','Y','1234',1,10)`, [f.id], 'leitor não cadastra cartão');
await expectErr(U.ana, `insert into cartoes (familia_id,dono,banco,final,dia_fechamento,dia_vencimento) values ($1,'X','Y','12345',1,10)`, [f.id], 'final precisa ter exatamente 4 dígitos');
check((await as(U.eva, `select * from cartoes`)).rows.length === 0, 'Eva (de fora) não vê os cartões');
const f2 = await one(U.eva, `select * from criar_familia('Outra')`);
const kEva = await one(U.eva, `insert into cartoes (familia_id,dono,banco,final,dia_fechamento,dia_vencimento) values ($1,'Eva','Z','0000',5,15) returning id`, [f2.id]);

console.log('Contas fixas e parceladas');
await as(U.ana, `insert into contas (familia_id,nome,categoria,valor_previsto,dia_vencimento,tipo,forma_pagamento,dono_id,observacao) values ($1,'Aluguel','Moradia',1200,5,'fixa','pix',null,'Pix para a Sra. Marta')`, [f.id]);
await as(U.ana, `insert into contas (familia_id,nome,categoria,valor_previsto,tipo,forma_pagamento,cartao_id,dono_id) values ($1,'Streaming','Lazer',39.9,'fixa','cartao',$2,$3)`, [f.id, k1.id, U.bruno]);
const gel = await one(U.ana, `insert into contas (familia_id,nome,categoria,valor_previsto,tipo,forma_pagamento,cartao_id,parcelas_total,parcela_inicial,data_compra) values ($1,'Geladeira','Casa',250,'parcelada','cartao',$2,10,3,'2026-11-10') returning primeira_competencia::text pc`, [f.id, k1.id]);
check(gel.pc === '2026-11-01', 'parcelada no cartão: 1ª parcela lançada na fatura certa (nov/2026)');
const ipva = await one(U.ana, `insert into contas (familia_id,nome,categoria,valor_previsto,dia_vencimento,tipo,forma_pagamento,parcelas_total) values ($1,'IPVA','Transporte',412.6,29,'parcelada','boleto',3) returning primeira_competencia::text pc`, [f.id]);
const hoje = (await db.query(`select current_date::text d, date_trunc('month',current_date)::date::text m`)).rows[0];
check(ipva.pc !== null && ipva.pc >= hoje.m, 'parcelada no boleto: 1ª parcela no mês atual ou no seguinte (' + ipva.pc + ')');
await expectErr(U.ana, `insert into contas (familia_id,nome,valor_previsto,dia_vencimento,tipo,forma_pagamento,dono_id) values ($1,'X',1,1,'fixa','pix',$2)`, [f.id, U.eva], 'dono precisa ser membro da família');
await expectErr(U.ana, `insert into contas (familia_id,nome,valor_previsto,tipo,forma_pagamento,cartao_id) values ($1,'X',1,'fixa','cartao',$2)`, [f.id, kEva.id], 'não usa cartão de outra família');
await expectErr(U.ana, `insert into contas (familia_id,nome,valor_previsto,tipo,forma_pagamento) values ($1,'X',1,'fixa','cartao')`, [f.id], 'forma cartão exige um cartão');
await expectErr(U.ana, `insert into contas (familia_id,nome,valor_previsto,dia_vencimento,tipo,forma_pagamento,parcelas_total,parcela_inicial) values ($1,'X',1,5,'parcelada','pix',3,4)`, [f.id], 'parcela inicial não passa do total');
await as(U.ana, `update contas set criado_em='2026-01-01' where familia_id=$1`, [f.id]);

// gera de nov/2026 a out/2027
const gerados = {};
for (let m = 0; m < 12; m++) {
  const comp = (await db.query(`select ('2026-11-01'::date + make_interval(months=>$1))::date::text c`, [m])).rows[0].c;
  await as(U.caio, `select gerar_contas_mes($1,$2)`, [f.id, comp]);
  gerados[comp] = (await as(U.ana, `select nome, parcela_num, vencimento::text v, dono_id, observacao from contas_mes where familia_id=$1 and competencia=$2 order by nome`, [f.id, comp])).rows;
}
const parcelasGel = Object.values(gerados).flat().filter(r => r.nome === 'Geladeira');
check(parcelasGel.length === 8, `geladeira gera exatamente 8 parcelas (3 a 10): ${parcelasGel.length}`);
check(parcelasGel[0].parcela_num === 3 && parcelasGel.at(-1).parcela_num === 10, 'numeração das parcelas 3 → 10');
check(gerados['2026-11-01'].find(r => r.nome === 'Geladeira').v === '2026-11-30', 'parcela no cartão vence no dia do cartão (30/11)');
check(gerados['2027-02-01'].find(r => r.nome === 'Streaming').v === '2027-02-28', 'fixa no cartão em fevereiro vence dia 28');
check(gerados['2026-11-01'].find(r => r.nome === 'Streaming').dono_id === U.bruno, 'dono da conta vai para o mês');
check(gerados['2026-11-01'].find(r => r.nome === 'Aluguel').observacao === 'Pix para a Sra. Marta', 'observação vai para o mês');
const ipvaRows = Object.values(gerados).flat().filter(r => r.nome === 'IPVA');
check(ipvaRows.length === 3, 'IPVA 3x gera 3 meses e para: ' + ipvaRows.length);
const n1 = (await as(U.ana, `select gerar_contas_mes($1,'2026-11-01') n`, [f.id])).rows[0].n;
check(n1 === 0, 'gerar de novo não duplica');

console.log('Avulsas e gastos no cartão');
const av = await one(U.ana, `insert into contas_mes (familia_id,nome,categoria,competencia,vencimento,valor,forma_pagamento,cartao_id,data_compra) values ($1,'Presente','Outros','2026-11-01','2026-11-28',150,'cartao',$2,'2026-11-28') returning competencia::text c, vencimento::text v, tipo`, [f.id, k1.id]);
check(av.c === '2026-12-01' && av.v === '2026-12-30' && av.tipo === 'avulsa', 'compra à vista no dia 28 vai para a fatura de dez (vence 30/12)');
const g = await one(U.bruno, `insert into gastos (familia_id,categoria,valor,data,forma_pagamento,cartao_id,para_quem) values ($1,'Mercado',412.35,'2026-11-26','cartao',$2,$3) returning fatura_competencia::text fc`, [f.id, k1.id, U.ana]);
check(g.fc === '2026-12-01', 'gasto no cartão dia 26 entra na fatura de dezembro');
const g2 = await one(U.bruno, `insert into gastos (familia_id,categoria,valor,data) values ($1,'Padaria',29.9,'2026-11-28') returning forma_pagamento, para_quem, fatura_competencia`, [f.id]);
check(g2.forma_pagamento === 'pix' && g2.para_quem === null && g2.fatura_competencia === null, '"para quem foi" é opcional; Pix sem fatura');
await expectErr(U.bruno, `insert into gastos (familia_id,categoria,valor,para_quem) values ($1,'X',1,$2)`, [f.id, U.eva], 'para quem foi precisa ser membro');

console.log('Faturas');
await expectErr(U.caio, `select pagar_fatura($1,'2026-11-01',true)`, [k1.id], 'leitor não paga fatura');
await expectErr(U.eva, `select pagar_fatura($1,'2026-11-01',true)`, [k1.id], 'Eva não paga fatura dos outros');
await as(U.bruno, `select pagar_fatura($1,'2026-11-01',true)`, [k1.id]);
const fat = await one(U.ana, `select status, pago_por from faturas where cartao_id=$1 and competencia='2026-11-01'`, [k1.id]);
check(fat.status === 'paga' && fat.pago_por === U.bruno, 'fatura paga registra quem pagou');
const itens = (await as(U.ana, `select status, pago_por from contas_mes where cartao_id=$1 and competencia='2026-11-01'`, [k1.id])).rows;
check(itens.length === 2 && itens.every(r => r.status === 'paga' && r.pago_por === U.bruno), 'itens da fatura ficam pagos junto');
const dez = (await as(U.ana, `select status from contas_mes where cartao_id=$1 and competencia='2026-12-01'`, [k1.id])).rows;
check(dez.every(r => r.status === 'pendente'), 'fatura do mês seguinte continua pendente');
await as(U.bruno, `select pagar_fatura($1,'2026-11-01',false)`, [k1.id]);
check((await one(U.ana, `select status, pago_por from faturas where cartao_id=$1 and competencia='2026-11-01'`, [k1.id])).pago_por === null, 'desfazer pagamento da fatura');
await expectErr(U.ana, `insert into faturas (cartao_id,competencia,familia_id,status) values ($1,'2027-01-01',$2,'paga')`, [k1.id, f.id], 'fatura não é escrita direto (só pela RPC)');
check((await as(U.eva, `select * from faturas`)).rows.length === 0, 'Eva não vê faturas da família');

console.log('Exclusões');
await expectErr(U.ana, `delete from cartoes where id=$1`, [k1.id], 'cartão com lançamentos não pode ser apagado (arquivar)');
const arq = await as(U.ana, `update cartoes set ativo=false where id=$1`, [k1.id]);
check(arq.affectedRows === 1, 'cartão pode ser arquivado');
const del = await as(U.ana, `delete from familias where id=$1`, [f.id]);
check(del.affectedRows === 1, 'excluir família apaga tudo em cascata (inclusive cartões)');

console.log(`\n${ok} ok, ${fail} falhas`);
process.exit(fail ? 1 : 0);
