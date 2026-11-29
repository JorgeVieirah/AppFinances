/**
 * Modo demonstração: tudo roda no próprio aparelho, com dados de exemplo.
 * Segue as mesmas regras do banco (ver regras.ts e supabase/migrations).
 */
import type { Api } from './tipos';
import type { Cartao, Conta, ContaMes, Fatura, Gasto, MembroInfo, Papel, Perfil, Sessao } from '../types';
import { competenciaDe, fimDoMes, hojeISO, somarMeses } from '../format';
import { competenciaFatura, contaNoMes, diaNoMes, primeiraCompetencia, vencimentoNoMes } from '../regras';

interface Familia { id: string; nome: string; codigo_convite: string; criado_por: string }
interface Membro { familia_id: string; user_id: string; papel: Papel; entrou_em: string }
interface Banco {
  perfis: Perfil[]; familias: Familia[]; membros: Membro[]; cartoes: Cartao[]; contas: Conta[];
  contasMes: ContaMes[]; gastos: Gasto[]; faturas: (Fatura & { familia_id: string })[];
}

const CHAVE = 'home-finance-family:demo:v2';
const EU = 'demo-jorge', ANA = 'demo-ana', LUCAS = 'demo-lucas';
const FAM = 'demo-familia';
let seq = 0;
const novoId = (p: string) => `${p}-${Date.now().toString(36)}-${(seq++).toString(36)}`;
const codigo = () => Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, 'X');
const espera = <T>(v: T) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), 60));
const agora = () => new Date().toISOString();

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------
// Geração (igual à RPC gerar_contas_mes)
// ---------------------------------------------------------------------
function gerar(b: Banco, fid: string, comp: string) {
  for (const c of b.contas.filter((x) => x.familia_id === fid)) {
    const no = contaNoMes(c, comp);
    if (!no) continue;
    if (b.contasMes.some((m) => m.conta_id === c.id && m.competencia === comp)) continue;
    b.contasMes.push({
      id: novoId('cm'), familia_id: fid, conta_id: c.id, nome: c.nome, categoria: c.categoria, competencia: comp,
      vencimento: vencimentoNoMes(c, comp, b.cartoes), valor: c.valor_previsto, status: 'pendente', pago_em: null,
      pago_por: null, observacao: c.observacao, tipo: c.tipo, forma_pagamento: c.forma_pagamento, cartao_id: c.cartao_id,
      parcela_num: no.parcela, parcelas_total: c.parcelas_total, data_compra: null, dono_id: c.dono_id,
    });
  }
}

function pagarFat(b: Banco, cartaoId: string, comp: string, pagar: boolean, quem: string) {
  const k = b.cartoes.find((c) => c.id === cartaoId)!;
  const f = b.faturas.find((x) => x.cartao_id === cartaoId && x.competencia === comp);
  const dados = { status: pagar ? 'paga' as const : 'pendente' as const, pago_em: pagar ? agora() : null, pago_por: pagar ? quem : null };
  if (f) Object.assign(f, dados);
  else b.faturas.push({ cartao_id: cartaoId, competencia: comp, familia_id: k.familia_id, ...dados });
  for (const m of b.contasMes.filter((x) => x.cartao_id === cartaoId && x.competencia === comp)) {
    Object.assign(m, dados);
  }
}

// ---------------------------------------------------------------------
// Dados de exemplo, relativos à data de hoje
// ---------------------------------------------------------------------
function semear(): Banco {
  const hoje = hojeISO();
  const diaHoje = Number(hoje.slice(8, 10));
  const C = competenciaDe(hoje);
  const inicio = somarMeses(C, -5);
  const criado = `${inicio}T12:00:00.000Z`;
  const b: Banco = {
    perfis: [
      { id: EU, nome: 'Jorge', cor: '#5E7466', configurado: true },
      { id: ANA, nome: 'Ana', cor: '#9A7B62', configurado: true },
      { id: LUCAS, nome: 'Lucas', cor: '#D9925B', configurado: true },
    ],
    familias: [{ id: FAM, nome: 'Família LMGV', codigo_convite: '7KQ2M9XA', criado_por: EU }],
    membros: [
      { familia_id: FAM, user_id: EU, papel: 'admin', entrou_em: criado },
      { familia_id: FAM, user_id: ANA, papel: 'membro', entrou_em: criado },
      { familia_id: FAM, user_id: LUCAS, papel: 'leitor', entrou_em: criado },
    ],
    cartoes: [
      { id: 'k-jorge', familia_id: FAM, dono: 'Jorge', banco: 'Banco do Norte', final: '4417', dia_fechamento: 22, dia_vencimento: 30, cor: '#5E7466', ativo: true },
      { id: 'k-ana', familia_id: FAM, dono: 'Ana', banco: 'Banco Sol', final: '0932', dia_fechamento: 3, dia_vencimento: 10, cor: '#9A7B62', ativo: true },
    ],
    contas: [], contasMes: [], gastos: [], faturas: [],
  };

  const base = { familia_id: FAM, ativa: true, parcelas_total: null, parcela_inicial: 1, primeira_competencia: null, data_compra: null, criado_em: criado };
  const fixa = (nome: string, categoria: string, valor: number, forma: Conta['forma_pagamento'], dia: number | null, extra: Partial<Conta> = {}): Conta => ({
    ...base, id: novoId('c'), nome, categoria, valor_previsto: valor, forma_pagamento: forma, dia_vencimento: dia,
    cartao_id: null, observacao: null, dono_id: null, tipo: 'fixa', ...extra,
  });
  const parc = (nome: string, categoria: string, valor: number, total: number, atualAgora: number, extra: Partial<Conta>): Conta => ({
    ...fixa(nome, categoria, valor, 'pix', null, extra), tipo: 'parcelada', parcelas_total: total, parcela_inicial: 1,
    primeira_competencia: somarMeses(C, -(atualAgora - 1)),
  });
  b.contas.push(
    fixa('Aluguel', 'Moradia', 1200, 'pix', 5, { observacao: 'Pix para a Sra. Marta, proprietária' }),
    fixa('Faculdade do Lucas', 'Educação', 650, 'boleto', 8, { dono_id: LUCAS, observacao: 'Mensalidade do semestre' }),
    fixa('Energia', 'Energia', 180, 'boleto', 10, { observacao: 'Valor varia; ajuste no mês' }),
    fixa('Água', 'Água', 90, 'pix', 15, { observacao: 'Leitura do hidrômetro todo dia 05' }),
    fixa('Internet', 'Internet', 99.9, 'boleto', 20, { observacao: 'Plano 500 MB, fidelidade até mar/2027' }),
    fixa('Celular', 'Celular', 59.99, 'pix', 28, { dono_id: EU, observacao: 'Plano família com 3 linhas' }),
    fixa('Streaming', 'Lazer', 39.9, 'cartao', null, { cartao_id: 'k-jorge' }),
    fixa('Academia', 'Saúde', 119.9, 'cartao', null, { cartao_id: 'k-ana', dono_id: ANA, observacao: 'Plano anual da Ana' }),
    fixa('Curso de inglês', 'Educação', 180, 'pix', 12, { dono_id: LUCAS, ativa: false, observacao: 'Pausado até fevereiro' }),
    parc('Geladeira', 'Moradia', 250, 10, 3, { forma_pagamento: 'cartao', cartao_id: 'k-jorge', observacao: 'Loja do centro' }),
    parc('Notebook', 'Educação', 320, 12, 5, { forma_pagamento: 'cartao', cartao_id: 'k-ana', dono_id: ANA, observacao: 'Para o trabalho da Ana' }),
    parc('Tênis de corrida', 'Lazer', 89.9, 4, 2, { forma_pagamento: 'cartao', cartao_id: 'k-jorge', dono_id: LUCAS }),
    parc('IPVA', 'Transporte', 412.6, 3, 2, { forma_pagamento: 'boleto', dia_vencimento: 29, observacao: 'IPVA do carro prata' }),
  );

  // meses anteriores: tudo pago
  const r = rng(42);
  const pessoas = [EU, ANA];
  for (let i = -5; i <= 0; i++) {
    const comp = somarMeses(C, i);
    gerar(b, FAM, comp);
    if (i < 0) {
      b.contasMes.filter((m) => m.competencia === comp && !m.cartao_id).forEach((m, j) => {
        Object.assign(m, { status: 'paga', pago_em: `${m.vencimento}T10:00:00.000Z`, pago_por: pessoas[j % 2] });
      });
      pagarFat(b, 'k-jorge', comp, true, EU);
      pagarFat(b, 'k-ana', comp, true, ANA);
      const cats: [string, string, number][] = [['Mercado', 'Mercado', 180], ['Alimentação', 'Lanche', 45], ['Transporte', 'Gasolina', 140],
        ['Saúde', 'Farmácia', 50], ['Lazer', 'Cinema', 60], ['Mercado', 'Feira', 90], ['Alimentação', 'Pizza', 70], ['Pets', 'Ração', 65]];
      const fim = Number(fimDoMes(comp).slice(8, 10));
      for (let n = 0; n < 11; n++) {
        const [cat, desc, v] = cats[Math.floor(r() * cats.length)];
        const d = `${comp.slice(0, 8)}${String(1 + Math.floor(r() * fim)).padStart(2, '0')}`;
        b.gastos.push({
          id: novoId('g'), familia_id: FAM, user_id: [EU, ANA, LUCAS][Math.floor(r() * 3)], categoria: cat,
          valor: Math.round(v * (0.6 + r() * 0.9) * 100) / 100, data: d, descricao: desc, forma_pagamento: 'pix',
          cartao_id: null, fatura_competencia: null, para_quem: null, criado_em: `${d}T12:00:00.000Z`,
        });
      }
    }
  }

  // mês atual
  const pagar = (nome: string, dia: number, quem: string) => {
    const m = b.contasMes.find((x) => x.competencia === C && x.nome === nome);
    if (m && diaHoje > dia) Object.assign(m, { status: 'paga', pago_em: agora(), pago_por: quem });
  };
  pagar('Aluguel', 5, ANA);
  pagar('Faculdade do Lucas', 8, EU);
  pagar('Energia', 10, EU);
  const energia = b.contasMes.find((x) => x.competencia === C && x.nome === 'Energia');
  if (energia) { energia.valor = 203.17; energia.observacao = 'Bandeira amarela neste mês'; }
  if (diaHoje > 10) pagarFat(b, 'k-ana', C, true, ANA);
  const dConserto = diaNoMes(C, Math.min(12, diaHoje));
  b.contasMes.push({
    id: novoId('cm'), familia_id: FAM, conta_id: null, nome: 'Conserto da máquina', categoria: 'Moradia', competencia: C,
    vencimento: dConserto, valor: 180, status: 'paga', pago_em: agora(), pago_por: EU, observacao: 'Técnico Sr. Paulo',
    tipo: 'avulsa', forma_pagamento: 'pix', cartao_id: null, parcela_num: null, parcelas_total: null, data_compra: null, dono_id: null,
  });

  const atuais: [number, string, number, string, string, string | null][] = [
    [3, 'Alimentação', 78.5, 'Pizza de sexta', EU, null], [5, 'Mercado', 186.4, 'Mercado da semana', ANA, 'k-ana'],
    [9, 'Lazer', 45, 'Cinema', LUCAS, null], [12, 'Transporte', 150, 'Gasolina', EU, 'k-jorge'], [14, 'Saúde', 32.7, 'Remédio', ANA, null],
    [18, 'Mercado', 96.4, 'Feira', ANA, null], [20, 'Alimentação', 41, 'Lanche', EU, null], [22, 'Saúde', 58.9, 'Farmácia', EU, null],
    [23, 'Transporte', 22, 'Uber', LUCAS, null], [24, 'Alimentação', 36.5, 'Açaí', LUCAS, null], [26, 'Mercado', 412.35, 'Compra do mês', ANA, 'k-ana'],
    [27, 'Pets', 64.9, 'Ração do Thor', EU, 'k-jorge'], [28, 'Alimentação', 29.9, 'Padaria', ANA, null],
  ];
  for (const [d, cat, v, desc, quem, k] of atuais) {
    if (d > diaHoje) continue;
    const data = diaNoMes(C, d);
    const kk = b.cartoes.find((c) => c.id === k);
    b.gastos.push({
      id: novoId('g'), familia_id: FAM, user_id: quem, categoria: cat, valor: v, data, descricao: desc,
      forma_pagamento: kk ? 'cartao' : 'pix', cartao_id: kk?.id ?? null,
      fatura_competencia: kk ? competenciaFatura(kk.dia_fechamento, kk.dia_vencimento, data) : null,
      para_quem: desc === 'Remédio' ? LUCAS : null, criado_em: `${data}T12:00:00.000Z`,
    });
  }
  return b;
}

// ---------------------------------------------------------------------
export function criarApiDemo(): Api {
  let b: Banco;
  try {
    const salvo = localStorage.getItem(CHAVE);
    b = salvo ? JSON.parse(salvo) : semear();
  } catch {
    b = semear();
  }
  const salvar = () => { try { localStorage.setItem(CHAVE, JSON.stringify(b)); } catch { /* sem armazenamento */ } };
  salvar();
  const sess: Sessao = { userId: EU, email: 'jorge@exemplo.com' };
  const ouvintes = new Set<(s: Sessao | null) => void>();
  let logado = true;

  const exige = <T>(v: T | undefined, msg: string): T => { if (v === undefined) throw new Error(msg); return v; };

  return {
    modo: 'demo',
    async sessao() { return logado ? sess : null; },
    aoMudarSessao(cb) { ouvintes.add(cb); return () => ouvintes.delete(cb); },
    async entrar() { logado = true; ouvintes.forEach((f) => f(sess)); },
    async cadastrar() { logado = true; ouvintes.forEach((f) => f(sess)); return { precisaConfirmar: false }; },
    async sair() { logado = false; ouvintes.forEach((f) => f(null)); },
    async entrarComGoogle() { logado = true; ouvintes.forEach((f) => f(sess)); },
    async recuperarSenha() { await espera(null); },
    async definirNovaSenha() { await espera(null); },
    aoRecuperarSenha() { return () => {}; },

    async perfil(id) { return espera(b.perfis.find((p) => p.id === id) ?? null); },
    async salvarPerfil(id, d) {
      const p = b.perfis.find((x) => x.id === id);
      if (p) Object.assign(p, { nome: d.nome, cor: d.cor, configurado: true });
      salvar();
    },
    async familiasSoEuAdmin() {
      return espera(b.familias.filter((f) => b.membros.some((m) => m.familia_id === f.id && m.user_id === EU && m.papel === 'admin')
        && !b.membros.some((m) => m.familia_id === f.id && m.papel === 'admin' && m.user_id !== EU)).map((f) => f.nome));
    },
    async excluirMinhaConta() {
      b = semear(); salvar(); logado = false; ouvintes.forEach((f) => f(null));
    },
    async minhasFamilias(uid) {
      return espera(b.membros.filter((m) => m.user_id === uid).map((m) => ({ ...b.familias.find((f) => f.id === m.familia_id)!, papel: m.papel })));
    },
    async criarFamilia(nome) {
      const f = { id: novoId('f'), nome: nome.trim(), codigo_convite: codigo(), criado_por: EU };
      b.familias.push(f); b.membros.push({ familia_id: f.id, user_id: EU, papel: 'admin', entrou_em: agora() }); salvar();
      return espera(f.id);
    },
    async entrarFamilia(cod) {
      const f = exige(b.familias.find((x) => x.codigo_convite === cod.trim().toUpperCase()), 'Código de convite inválido.');
      if (!b.membros.some((m) => m.familia_id === f.id && m.user_id === EU)) b.membros.push({ familia_id: f.id, user_id: EU, papel: 'membro', entrou_em: agora() });
      salvar(); return espera(f.id);
    },
    async novoCodigo(fid) { const f = b.familias.find((x) => x.id === fid)!; f.codigo_convite = codigo(); salvar(); return espera(f.codigo_convite); },
    async renomearFamilia(fid, nome) { b.familias.find((x) => x.id === fid)!.nome = nome; salvar(); },
    async excluirFamilia(fid) {
      b.familias = b.familias.filter((f) => f.id !== fid);
      for (const k of ['membros', 'cartoes', 'contas', 'contasMes', 'gastos', 'faturas'] as const) {
        (b[k] as { familia_id: string }[]) = (b[k] as { familia_id: string }[]).filter((x) => x.familia_id !== fid);
      }
      salvar();
    },
    async membros(fid): Promise<MembroInfo[]> {
      return espera(b.membros.filter((m) => m.familia_id === fid).map((m) => ({
        user_id: m.user_id, papel: m.papel, entrou_em: m.entrou_em,
        nome: b.perfis.find((p) => p.id === m.user_id)?.nome ?? '—', cor: b.perfis.find((p) => p.id === m.user_id)?.cor ?? null,
      })));
    },
    async mudarPapel(fid, uid, papel) {
      const m = b.membros.find((x) => x.familia_id === fid && x.user_id === uid)!;
      if (m.papel === 'admin' && papel !== 'admin' && !b.membros.some((x) => x.familia_id === fid && x.papel === 'admin' && x.user_id !== uid)) {
        throw new Error('A família precisa de pelo menos um administrador.');
      }
      m.papel = papel; salvar();
    },
    async removerMembro(fid, uid) {
      const m = b.membros.find((x) => x.familia_id === fid && x.user_id === uid)!;
      if (m.papel === 'admin' && !b.membros.some((x) => x.familia_id === fid && x.papel === 'admin' && x.user_id !== uid)) {
        throw new Error('A família precisa de pelo menos um administrador.');
      }
      b.membros = b.membros.filter((x) => x !== m); salvar();
    },

    async gerarMes(fid, comp) { gerar(b, fid, comp); salvar(); },
    async contasMes(fid, de, ate) { return espera(b.contasMes.filter((m) => m.familia_id === fid && m.competencia >= de && m.competencia <= ate)); },
    async atualizarContaMes(id, mud) {
      const m = exige(b.contasMes.find((x) => x.id === id), 'Conta não encontrada.');
      if (mud.status && mud.status !== m.status) {
        Object.assign(mud, mud.status === 'paga' ? { pago_em: agora(), pago_por: EU } : { pago_em: null, pago_por: null });
      }
      Object.assign(m, mud); salvar(); return espera(m);
    },
    async criarAvulsa(d) {
      let competencia = competenciaDe(d.vencimento), vencimento = d.vencimento;
      const k = b.cartoes.find((x) => x.id === d.cartao_id);
      if (d.forma_pagamento === 'cartao' && k) {
        competencia = competenciaFatura(k.dia_fechamento, k.dia_vencimento, d.data_compra ?? hojeISO());
        vencimento = diaNoMes(competencia, k.dia_vencimento);
      }
      const m: ContaMes = {
        ...d, id: novoId('cm'), conta_id: null, competencia, vencimento, status: 'pendente', pago_em: null, pago_por: null,
        tipo: 'avulsa', parcela_num: null, parcelas_total: null,
        cartao_id: d.forma_pagamento === 'cartao' ? d.cartao_id : null,
      };
      b.contasMes.push(m); salvar(); return espera(m);
    },
    async excluirContaMes(id) { b.contasMes = b.contasMes.filter((x) => x.id !== id); salvar(); },

    async contas(fid) { return espera(b.contas.filter((c) => c.familia_id === fid)); },
    async salvarConta(d, id) {
      const antigo = id ? b.contas.find((c) => c.id === id) : undefined;
      const c: Conta = {
        ...(antigo ?? { id: novoId('c'), criado_em: agora(), ativa: true, primeira_competencia: null }),
        ...d,
      } as Conta;
      if (c.forma_pagamento !== 'cartao') { c.cartao_id = null; c.data_compra = null; }
      if (c.tipo === 'fixa') { c.parcelas_total = null; c.parcela_inicial = 1; c.primeira_competencia = null; }
      else if (!antigo || antigo.data_compra !== c.data_compra || antigo.cartao_id !== c.cartao_id || !c.primeira_competencia) {
        c.primeira_competencia = primeiraCompetencia(c, b.cartoes.find((k) => k.id === c.cartao_id));
      }
      if (antigo) Object.assign(antigo, c); else b.contas.push(c);
      salvar(); return espera(c);
    },
    async excluirConta(id) {
      b.contas = b.contas.filter((c) => c.id !== id);
      b.contasMes.forEach((m) => { if (m.conta_id === id) m.conta_id = null; });
      salvar();
    },

    async cartoes(fid) { return espera(b.cartoes.filter((k) => k.familia_id === fid)); },
    async salvarCartao(d, id) {
      if (id) { const k = b.cartoes.find((x) => x.id === id)!; Object.assign(k, d); salvar(); return espera(k); }
      const k: Cartao = { ativo: true, ...d, id: novoId('k') }; b.cartoes.push(k); salvar(); return espera(k);
    },
    async excluirCartao(id) {
      if (b.contas.some((c) => c.cartao_id === id) || b.contasMes.some((c) => c.cartao_id === id) || b.gastos.some((g) => g.cartao_id === id)) {
        throw new Error('violates RESTRICT');
      }
      b.cartoes = b.cartoes.filter((k) => k.id !== id); salvar();
    },
    async faturas(fid, de, ate) { return espera(b.faturas.filter((f) => f.familia_id === fid && f.competencia >= de && f.competencia <= ate)); },
    async pagarFatura(cid, comp, pagar) { pagarFat(b, cid, comp, pagar, EU); salvar(); },

    async gastos(fid, de, ate) {
      return espera(b.gastos.filter((g) => g.familia_id === fid && g.data >= de && g.data <= ate)
        .sort((x, y) => y.data.localeCompare(x.data) || y.criado_em.localeCompare(x.criado_em)));
    },
    async gastosDeFatura(fid, de, ate) {
      return espera(b.gastos.filter((g) => g.familia_id === fid && g.fatura_competencia && g.fatura_competencia >= de && g.fatura_competencia <= ate));
    },
    async adicionarGasto(d) {
      const k = b.cartoes.find((x) => x.id === d.cartao_id);
      const g: Gasto = {
        ...d, id: novoId('g'), user_id: EU, criado_em: agora(),
        cartao_id: d.forma_pagamento === 'cartao' ? d.cartao_id : null,
        fatura_competencia: d.forma_pagamento === 'cartao' && k ? competenciaFatura(k.dia_fechamento, k.dia_vencimento, d.data) : null,
      };
      b.gastos.push(g); salvar(); return espera(g);
    },
    async removerGasto(id) { b.gastos = b.gastos.filter((g) => g.id !== id); salvar(); },

    restaurarDemo() { b = semear(); salvar(); },
  };
}
