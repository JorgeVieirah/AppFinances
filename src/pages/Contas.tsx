import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, mensagemErro } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { useCarregar } from '../lib/useCarregar';
import { competenciaDe, diaMes, formatarBRL, mesCurto, somarMeses } from '../lib/format';
import { parcelaNoMes } from '../lib/regras';
import { iconeCategoria, NOME_FORMA, type Cartao, type Forma } from '../lib/types';
import Icone from '../components/Icone';
import { Avatar, BotaoConfirmar, Carregando } from '../components/ui';

type Tipo = 'todas' | 'fixa' | 'parcelada' | 'avulsa';
interface Linha {
  id: string; avulsa: boolean; nome: string; categoria: string; valor: number; forma: Forma; cartao: Cartao | undefined;
  tipo: 'fixa' | 'parcelada' | 'avulsa'; sub: string; dono: string | null; obs: string | null; pausada: boolean;
  parcela?: { n: number; total: number; falta: number }; ativaNoMes: boolean;
}

export default function Contas() {
  const { familia, podeEditar, pessoa, membros, mudou, toast } = useApp();
  const navigate = useNavigate();
  const comp = competenciaDe();
  const [tipo, setTipo] = useState<Tipo>('todas');
  const [dono, setDono] = useState<string>('todos');
  const [aberta, setAberta] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const fid = familia!.id;

  const { dados, carregando } = useCarregar(async () => {
    const [contas, cm, ks] = await Promise.all([api.contas(fid), api.contasMes(fid, comp, comp), api.cartoes(fid)]);
    return { contas, cm, ks };
  }, [fid, comp]);

  const linhas = useMemo<Linha[]>(() => {
    if (!dados) return [];
    const ks = dados.ks;
    const modelos: Linha[] = dados.contas.map((c) => {
      const k = ks.find((x) => x.id === c.cartao_id);
      let sub = c.forma_pagamento === 'cartao' ? `na fatura de ${k?.dono ?? 'cartão'}` : `todo dia ${c.dia_vencimento}`;
      let parcela: Linha['parcela'];
      let ativaNoMes = c.ativa;
      if (c.tipo === 'parcelada' && c.parcelas_total && c.primeira_competencia) {
        const n = parcelaNoMes(c, comp);
        const fim = somarMeses(c.primeira_competencia, c.parcelas_total - c.parcela_inicial);
        const atual = n ?? (comp < c.primeira_competencia ? c.parcela_inicial - 1 : c.parcelas_total);
        parcela = { n: atual, total: c.parcelas_total, falta: c.parcelas_total - atual };
        sub = n ? `${n} de ${c.parcelas_total} · termina ${mesCurto(fim)}` : comp < c.primeira_competencia ? `começa em ${mesCurto(c.primeira_competencia)}` : 'quitada';
        ativaNoMes = n !== null;
      }
      return {
        id: c.id, avulsa: false, nome: c.nome, categoria: c.categoria, valor: c.valor_previsto, forma: c.forma_pagamento, cartao: k,
        tipo: c.tipo, sub, dono: c.dono_id, obs: c.observacao, pausada: !c.ativa, parcela, ativaNoMes,
      };
    });
    const avulsas: Linha[] = dados.cm.filter((m) => !m.conta_id).map((m) => ({
      id: m.id, avulsa: true, nome: m.nome, categoria: m.categoria, valor: m.valor, forma: m.forma_pagamento,
      cartao: ks.find((x) => x.id === m.cartao_id), tipo: 'avulsa',
      sub: `${m.status === 'paga' ? 'paga' : 'vence'} ${diaMes(m.vencimento)}`, dono: m.dono_id, obs: m.observacao, pausada: false, ativaNoMes: true,
    }));
    return [...modelos, ...avulsas];
  }, [dados, comp]);

  const porDono = (l: Linha) => dono === 'todos' || (dono === 'familia' ? !l.dono : l.dono === dono);
  const visiveis = linhas.filter((l) => (tipo === 'todas' || l.tipo === tipo) && porDono(l));
  const fixas = linhas.filter((l) => l.tipo === 'fixa' && !l.pausada && porDono(l)).reduce((s, l) => s + l.valor, 0);
  const parcelas = linhas.filter((l) => l.tipo === 'parcelada' && l.ativaNoMes && porDono(l)).reduce((s, l) => s + l.valor, 0);

  async function pausar(id: string, pausada: boolean) {
    const c = dados!.contas.find((x) => x.id === id)!;
    try {
      const { id: _i, criado_em: _c, primeira_competencia: _p, ...resto } = c;
      await api.salvarConta({ ...resto, ativa: pausada }, id);
      toast(pausada ? 'Conta reativada' : 'Conta pausada: não entra nos próximos meses');
      mudou();
    } catch (e) { setErro(mensagemErro(e)); }
  }
  async function excluir(l: Linha) {
    try {
      if (l.avulsa) await api.excluirContaMes(l.id); else await api.excluirConta(l.id);
      toast('Conta excluída. Os meses já lançados ficam no histórico.');
      setAberta(null); mudou();
    } catch (e) { setErro(mensagemErro(e)); }
  }

  const grupos: [Linha['tipo'], string, string][] = [['fixa', 'Contas fixas', 'fixa'], ['parcelada', 'Parceladas', 'parcela'], ['avulsa', `Avulsas de ${mesCurto(comp, false)}`, 'contas']];

  return (
    <>
      <div className="titulo-pagina">
        <h1>Contas</h1>
        {podeEditar && <Link to="/contas/nova" className="btn primario pilula-btn">+ Nova conta</Link>}
      </div>

      <div className="cabecalho" style={{ marginTop: 12, padding: '13px 15px' }}>
        <div style={{ fontSize: 15, opacity: 0.92 }}>
          Compromisso todo mês{dono !== 'todos' ? ` · ${dono === 'familia' ? 'da família' : `de ${pessoa(dono).nome}`}` : ''}
        </div>
        <div className="cab-valor">{formatarBRL(fixas + parcelas)}</div>
        <div className="barra-composta" style={{ background: 'rgb(255 255 255 / .25)', height: 8 }}>
          <div style={{ flex: fixas || 0.0001, background: '#fff' }} /><div style={{ flex: parcelas, background: 'var(--destaque)' }} />
        </div>
        <div className="pequeno-t" style={{ display: 'flex', gap: 14 }}>
          <span><span className="quadradinho" style={{ background: '#fff' }} /> Fixas {formatarBRL(fixas)}</span>
          <span><span className="quadradinho" style={{ background: 'var(--destaque)' }} /> Parcelas {formatarBRL(parcelas)}</span>
        </div>
      </div>

      <div className="chips" style={{ marginTop: 12 }}>
        {([['todas', 'Todas'], ['fixa', 'Fixas'], ['parcelada', 'Parceladas'], ['avulsa', 'Avulsas']] as [Tipo, string][]).map(([v, l]) => (
          <button key={v} type="button" className={`chip ${tipo === v ? 'on' : ''}`} onClick={() => { setTipo(v); setAberta(null); }}>{l}</button>
        ))}
      </div>
      <div className="chips" style={{ marginTop: 6 }}>
        <button type="button" className={`chip ${dono === 'todos' ? 'on' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setDono('todos')}>De todos</button>
        <button type="button" className={`chip ${dono === 'familia' ? 'on' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setDono('familia')}>
          <Icone nome="familia" tamanho={16} fundo={dono === 'familia' ? '#fff' : 'var(--claro)'} />Família
        </button>
        {membros.map((m) => {
          const p = pessoa(m.user_id);
          return (
            <button key={m.user_id} type="button" className={`chip ${dono === m.user_id ? 'on' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }} onClick={() => setDono(m.user_id)}>
              <Avatar nome={p.nome} cor={p.cor} tamanho={16} />{p.nome}
            </button>
          );
        })}
      </div>

      {erro && <p className="erro">{erro}</p>}
      {carregando && !dados ? <Carregando /> : (
        <>
          {grupos.filter(([g]) => tipo === 'todas' || tipo === g).map(([g, titulo, ic]) => {
            const l = visiveis.filter((x) => x.tipo === g);
            if (!l.length && tipo === 'todas') return null;
            return (
              <section key={g}>
                <h2 className="secao"><Icone nome={ic} tamanho={22} />{titulo}</h2>
                {l.length === 0 && <p className="vazio">Nada por aqui.</p>}
                <div className="linhas">
                  {l.map((x) => {
                    const d = x.dono ? pessoa(x.dono) : null;
                    const ab = aberta === x.id;
                    return (
                      <div key={x.id} className="linha-wrap" style={{ opacity: x.pausada ? 0.6 : 1 }}>
                        <button type="button" className="linha" aria-expanded={ab} onClick={() => setAberta(ab ? null : x.id)}>
                          <Icone nome={iconeCategoria(x.categoria)} tamanho={34} fundo="var(--fundo)" />
                          <div className="meio">
                            <div>{x.nome}{x.pausada && <small> · pausada</small>}</div>
                            <small>{x.sub} · {d ? `de ${d.nome}` : 'da família'}</small>
                            {x.parcela && (
                              <div className="parcelas-barras" style={{ gap: 2 }}>
                                {Array.from({ length: x.parcela.total }, (_, j) => (
                                  <span key={j} style={{ height: 5, background: j < x.parcela!.n ? 'var(--escuro)' : 'var(--claro)' }} />
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="dir">
                            <div style={{ fontSize: 16 }}>{formatarBRL(x.valor)}</div>
                            <span className="pilula"><Icone nome={x.forma} tamanho={13} />{x.forma === 'cartao' ? `Cartão ${x.cartao?.dono ?? ''}` : NOME_FORMA[x.forma]}</span>
                          </div>
                          {d ? <Avatar nome={d.nome} cor={d.cor} tamanho={22} /> : <Icone nome="familia" tamanho={22} fundo="var(--claro)" />}
                        </button>
                        <div className={`expande ${ab ? 'aberto' : ''}`}>
                          <div><div className="dentro">
                            {x.obs && <div style={{ fontSize: 15, fontStyle: 'italic', opacity: 0.88, marginBottom: 8 }}>“{x.obs}”</div>}
                            {x.parcela && x.parcela.falta > 0 && (
                              <div className="pequeno-t" style={{ marginBottom: 8 }}>Falta pagar <b>{formatarBRL(x.parcela.falta * x.valor)}</b> em {x.parcela.falta} parcelas</div>
                            )}
                            {podeEditar ? (
                              <div className="acoes">
                                <button className="btn pequeno" onClick={() => navigate(x.avulsa ? `/contas/${x.id}?avulsa=1&m=${comp}` : `/contas/${x.id}`)}>Editar</button>
                                {x.tipo === 'fixa' && <button className="btn pequeno" onClick={() => pausar(x.id, x.pausada)}>{x.pausada ? 'Reativar' : 'Pausar'}</button>}
                                <BotaoConfirmar aoConfirmar={() => excluir(x)} confirmar="Toque de novo para excluir">Excluir</BotaoConfirmar>
                              </div>
                            ) : <p className="pequeno-t suave">Você pode só visualizar.</p>}
                          </div></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {visiveis.length === 0 && tipo === 'todas' && (
            <div className="vazio">
              <Icone nome="contas" tamanho={46} fundo="var(--claro)" />
              <span>{linhas.length ? 'Nenhuma conta com esse filtro.' : 'Nenhuma conta cadastrada ainda.'}</span>
              {podeEditar && !linhas.length && <Link to="/contas/nova" className="btn primario">Cadastrar conta</Link>}
            </div>
          )}
        </>
      )}
    </>
  );
}
