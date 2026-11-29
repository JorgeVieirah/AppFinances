import { useCallback, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, mensagemErro } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { useCarregar } from '../lib/useCarregar';
import { competenciaDe, diaMes, fimDoMes, formatarBRL, hojeISO, lerValor, nomeMes, somarMeses, valorParaCampo } from '../lib/format';
import { itensDaFatura, montarItensPainel, type ItemPainel } from '../lib/regras';
import { iconeCategoria, NOME_FORMA, type Forma } from '../lib/types';
import Icone from '../components/Icone';
import Carrossel from '../components/Carrossel';
import Grafico from '../components/Grafico';
import { Avatar, Carregando, NavegaMes, Valor } from '../components/ui';

export default function Painel() {
  const { familia, perfil, membros, sessao, pessoa, podeEditar, mudou, toast, pedir } = useApp();
  const navigate = useNavigate();
  const [comp, setComp] = useState(competenciaDe());
  const [sel, setSel] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const carrosselRef = useRef<HTMLDivElement>(null);
  const fid = familia!.id;
  const hoje = hojeISO();

  const { dados, carregando, erro: erroCarga } = useCarregar(async () => {
    await api.gerarMes(fid, comp);
    const de = somarMeses(comp, -5);
    const [cm, gs, gf, ks, fs] = await Promise.all([
      api.contasMes(fid, de, comp), api.gastos(fid, de, fimDoMes(comp)), api.gastosDeFatura(fid, comp, comp),
      api.cartoes(fid), api.faturas(fid, de, comp),
    ]);
    return { cm, gs, gf, ks, fs };
  }, [fid, comp]);

  const itens = useMemo(
    () => (dados ? montarItensPainel(comp, dados.cm, dados.gf, dados.ks, dados.fs, hoje) : []),
    [dados, comp, hoje],
  );

  const resumo = useMemo(() => {
    const r = { previsto: 0, pago: 0, pendente: 0, atrasado: 0, gastos: 0 };
    for (const it of itens) {
      r.previsto += it.valor;
      if (it.situacao === 'paga') r.pago += it.valor;
      else if (it.situacao === 'atrasada') r.atrasado += it.valor;
      else r.pendente += it.valor;
    }
    r.gastos = (dados?.gs ?? []).filter((g) => g.data >= comp && g.data <= fimDoMes(comp)).reduce((s, g) => s + Number(g.valor), 0);
    return r;
  }, [itens, dados, comp]);

  const porForma = useMemo(() => {
    const m: Record<Forma, number> = { pix: 0, boleto: 0, cartao: 0 };
    for (const it of itens) m[it.tipo === 'fatura' ? 'cartao' : it.conta.forma_pagamento] += it.valor;
    return m;
  }, [itens]);

  const cartoesAtivos = (dados?.ks ?? []).filter((k) => k.ativo);
  const outros = membros.filter((m) => m.user_id !== sessao?.userId).slice(0, 3);
  const pct = resumo.previsto ? Math.round((resumo.pago / resumo.previsto) * 100) : 0;
  const atrasadas = itens.filter((i) => i.situacao === 'atrasada').length;
  const selecionar = useCallback((id: string) => setSel(id), []);

  async function pagar(it: ItemPainel) {
    setErro('');
    try {
      const pagar = it.status !== 'paga';
      if (it.tipo === 'fatura') await api.pagarFatura(it.cartao.id, it.competencia, pagar);
      else await api.atualizarContaMes(it.conta.id, { status: pagar ? 'paga' : 'pendente' });
      toast(pagar ? `${it.nome} marcada como paga` : `Pagamento de ${it.nome} desfeito`);
      mudou();
    } catch (e) { setErro(mensagemErro(e)); }
  }

  async function editarValor(it: ItemPainel) {
    if (it.tipo !== 'conta') return;
    const txt = await pedir({ titulo: `Valor de ${it.nome}`, mensagem: `Ajuste só para ${nomeMes(comp).toLowerCase()} (ex.: a conta veio diferente). Os outros meses continuam com o valor previsto.`, valor: valorParaCampo(it.valor), teclado: 'decimal' });
    if (txt === null) return;
    const v = lerValor(txt);
    if (Number.isNaN(v) || v < 0) { setErro('Valor inválido.'); return; }
    try { await api.atualizarContaMes(it.conta.id, { valor: v }); mudou(); } catch (e) { setErro(mensagemErro(e)); }
  }

  const irPara = (id: string) => {
    setSel(id);
    carrosselRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <>
      <header className="cabecalho">
        <div className="cab-linha">
          <div className="cab-avatar">{perfil?.nome?.[0]?.toUpperCase() ?? '•'}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="cab-ola">Olá {perfil?.nome?.split(' ')[0] ?? ''}!</div>
            <div className="cab-sub">Membro: {familia!.nome}</div>
          </div>
          <div className="pilha">
            {outros.map((m) => { const p = pessoa(m.user_id); return <Avatar key={m.user_id} nome={p.nome} cor={p.cor} tamanho={28} borda="var(--cabecalho)" />; })}
          </div>
        </div>
        <div className="cab-rotulo">Gasto previsto p/ mês</div>
        <div className="cab-valor"><Valor v={resumo.previsto} /></div>
        <div className="barra-prog" aria-label={`${pct}% já pago`}><div style={{ width: `${pct}%` }} /></div>
        <div className="pequeno-t" style={{ marginTop: 4, opacity: 0.92 }}>{pct}% já pago</div>
      </header>

      <NavegaMes comp={comp} rotulo={nomeMes(comp)} aoMudar={(d) => { setComp((c) => somarMeses(c, d)); setSel(null); }} />
      {comp !== competenciaDe() && (
        <button className="btn pequeno" style={{ alignSelf: 'center', background: 'none', color: 'var(--escuro)' }}
          onClick={() => { setComp(competenciaDe()); setSel(null); }}>Voltar para o mês atual</button>
      )}
      <h1 style={{ textAlign: 'center', fontSize: 31, fontWeight: 500, color: 'var(--titulo)', margin: '4px 0 10px' }}>Contas do Mês</h1>

      {(erro || erroCarga) && <p className="erro">{erro || erroCarga}</p>}

      {carregando && !dados ? <Carregando /> : (
        <>
          <div ref={carrosselRef}>
            <Carrossel itens={itens} selecionado={sel} aoSelecionar={selecionar} aoPagar={pagar} aoEditarValor={editarValor}
              vazio={
                <div className="vazio" style={{ color: '#fff', opacity: 1, margin: 'auto' }}>
                  <Icone nome="contas" tamanho={44} fundo="var(--claro)" />
                  <span>Nenhuma conta neste mês.</span>
                  {podeEditar && <Link className="btn destaque" to="/contas/nova">Cadastrar a primeira conta</Link>}
                </div>
              } />
          </div>

          <section className="indicadores">
            {([
              ['Pago', resumo.pago, 'pago'],
              ['A pagar', resumo.pendente, 'apagar'],
              [atrasadas ? `Atrasadas (${atrasadas})` : 'Atrasadas', resumo.atrasado, 'atraso'],
              ['Gasto do mês', resumo.gastos, 'gastos'],
            ] as [string, number, string][]).map(([rot, v, ic]) => (
              <div key={ic} className="indicador">
                <Icone nome={ic} tamanho={34} fundo="var(--claro)" />
                <div>{rot}<br /><span className="v"><Valor v={v} /></span></div>
              </div>
            ))}
          </section>

          {dados && <Grafico comp={comp} contasMes={dados.cm} gastos={dados.gs} faturas={dados.fs} />}

          {cartoesAtivos.length > 0 && (
            <section>
              <h2 className="secao" style={{ justifyContent: 'space-between' }}>
                Meus cartões <Link to="/cartoes" className="voltar">Gerenciar ›</Link>
              </h2>
              <div className="mini-cartoes">
                {cartoesAtivos.map((k) => {
                  const total = itensDaFatura(k.id, comp, dados!.cm, dados!.gf).reduce((s, x) => s + x.valor, 0);
                  return (
                    <button key={k.id} className="mini-cartao" style={{ background: k.cor }} onClick={() => navigate(`/cartoes?c=${k.id}&m=${comp}`)}>
                      <div className="de">{k.dono} · {k.banco}</div>
                      <div className="v">{formatarBRL(total)}</div>
                      <div className="de">fatura · vence dia {k.dia_vencimento}</div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section>
            <h2 className="secao">Como vamos pagar</h2>
            <div className="como-pagar">
              {(['pix', 'boleto', 'cartao'] as Forma[]).map((f) => (
                <div key={f}>
                  <Icone nome={f} tamanho={28} fundo="var(--fundo)" />
                  <span>{NOME_FORMA[f]}</span>
                  <span style={{ fontSize: 16 }}>{formatarBRL(porForma[f])}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="lista-escura">
            <div className="cab">
              <span>Contas a pagar</span>
              {podeEditar && <Link to={`/contas/nova?tipo=avulsa&m=${comp}`} className="btn pilula-btn" style={{ background: 'var(--claro)' }}>Add conta avulsa</Link>}
            </div>
            {itens.filter((i) => i.status !== 'paga').map((it) => (
              <button key={it.id} className="item-claro" onClick={() => irPara(it.id)}>
                <Icone nome={it.tipo === 'fatura' ? 'cartao' : iconeCategoria(it.categoria)} tamanho={32} fundo="var(--fundo)" />
                <span style={{ flex: 1 }}>{it.nome}<br />
                  <small>vence {diaMes(it.vencimento)} · {it.tipo === 'fatura' ? `${it.cartao.banco} · ${it.itens.length} itens`
                    : it.conta.tipo === 'parcelada' ? `Parcela ${it.conta.parcela_num} de ${it.conta.parcelas_total}`
                      : it.conta.tipo === 'fixa' ? 'Conta fixa' : 'Avulsa'}</small>
                </span>
                <span style={{ textAlign: 'right' }}>{formatarBRL(it.valor)}<br />
                  <span className="bolinha" style={{ background: it.situacao === 'atrasada' ? 'var(--atrasada)' : 'var(--pendente)' }} />
                </span>
              </button>
            ))}
            {itens.length > 0 && itens.every((i) => i.status === 'paga') && (
              <p className="pequeno-t" style={{ marginTop: 8, opacity: 0.9 }}>Tudo pago neste mês.</p>
            )}
          </section>
        </>
      )}
    </>
  );
}
