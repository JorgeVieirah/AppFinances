import { useMemo, useState } from 'react';
import { api, mensagemErro } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { useCarregar } from '../lib/useCarregar';
import { competenciaDe, diaMes, diaSemana, fimDoMes, formatarBRL, hojeISO, lerValor, nomeMes, somarDias, somarMeses } from '../lib/format';
import { CATEGORIAS_GASTO, iconeCategoria } from '../lib/types';
import Icone from '../components/Icone';
import { Avatar, BotaoConfirmar, Carregando, NavegaMes, Valor } from '../components/ui';

const COR_CAT: Record<string, string> = {
  Mercado: 'var(--escuro)', Alimentação: 'var(--destaque)', Transporte: 'var(--cabecalho)', Saúde: '#9A7B62',
  Lazer: '#B9A27F', Pets: 'var(--traseiro)', Outros: '#7895AD',
};

export default function Gastos() {
  const { familia, podeEditar, ehAdmin, sessao, membros, pessoa, mudou, toast } = useApp();
  const [comp, setComp] = useState(competenciaDe());
  const [valor, setValor] = useState('');
  const [desc, setDesc] = useState('');
  const [cat, setCat] = useState('Mercado');
  const [forma, setForma] = useState('pix');
  const [paraQuem, setParaQuem] = useState<string | null>(null);
  const [verPara, setVerPara] = useState(false);
  const [erroV, setErroV] = useState('');
  const [erro, setErro] = useState('');
  const [fPessoa, setFPessoa] = useState('');
  const [fCat, setFCat] = useState('');
  const [novo, setNovo] = useState('');
  const [aberto, setAberto] = useState<string | null>(null);
  const fid = familia!.id;
  const hoje = hojeISO();

  const { dados, carregando } = useCarregar(async () => {
    const [gs, ks] = await Promise.all([api.gastos(fid, comp, fimDoMes(comp)), api.cartoes(fid)]);
    return { gs, ks: ks.filter((k) => k.ativo) };
  }, [fid, comp]);
  const gs = dados?.gs ?? [];

  const lista = gs.filter((g) => (!fPessoa || g.user_id === fPessoa) && (!fCat || g.categoria === fCat));
  const total = lista.reduce((s, g) => s + Number(g.valor), 0);
  const porPessoa = useMemo(() => {
    const m: Record<string, number> = {};
    gs.filter((g) => !fCat || g.categoria === fCat).forEach((g) => { const k = g.user_id ?? ''; m[k] = (m[k] ?? 0) + Number(g.valor); });
    return m;
  }, [gs, fCat]);
  const porCat = useMemo(() => {
    const m = new Map<string, number>();
    gs.filter((g) => !fPessoa || g.user_id === fPessoa).forEach((g) => m.set(g.categoria, (m.get(g.categoria) ?? 0) + Number(g.valor)));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [gs, fPessoa]);
  const totCat = porCat.reduce((s, [, v]) => s + v, 0) || 1;
  const dias = [...new Set(lista.map((g) => g.data))].sort((a, b) => b.localeCompare(a));

  async function adicionar() {
    const v = lerValor(valor);
    if (Number.isNaN(v) || v <= 0) { setErroV('Digite um valor maior que zero'); return; }
    setErro('');
    try {
      const data = comp === competenciaDe(hoje) ? hoje : fimDoMes(comp) < hoje ? fimDoMes(comp) : comp;
      const k = dados?.ks.find((x) => x.id === forma);
      const g = await api.adicionarGasto({
        familia_id: fid, categoria: cat, valor: v, data, descricao: desc.trim() || null,
        forma_pagamento: k ? 'cartao' : 'pix', cartao_id: k?.id ?? null, para_quem: paraQuem,
      });
      setValor(''); setDesc(''); setParaQuem(null); setVerPara(false); setFPessoa(''); setFCat('');
      setNovo(g.id);
      toast(`${formatarBRL(v)} em ${cat} registrado${k ? ' · entra na fatura' : ''}`);
      mudou();
    } catch (e) { setErro(mensagemErro(e)); }
  }

  async function remover(id: string) {
    try { await api.removerGasto(id); toast('Gasto removido'); setAberto(null); mudou(); } catch (e) { setErro(mensagemErro(e)); }
  }

  const rotuloDia = (d: string) => d === hoje ? 'Hoje' : d === somarDias(hoje, -1) ? 'Ontem' : `${diaSemana(d)} ${diaMes(d)}`;

  return (
    <>
      <div className="titulo-pagina" style={{ alignItems: 'flex-end' }}>
        <h1>Gastos</h1>
        <NavegaMes pequeno comp={comp} rotulo={nomeMes(comp)} aoMudar={(d) => setComp((c) => somarMeses(c, d))} />
      </div>

      {podeEditar && (
        <section className="registro">
          <div className="tit">Registrar rápido</div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input className={`input ${erroV ? 'ruim' : ''}`} inputMode="decimal" placeholder="R$ 0,00" style={{ width: 104, flex: 'none' }}
              value={valor} onChange={(e) => { setValor(e.target.value); setErroV(''); }} aria-label="Valor" />
            <input className="input" placeholder="O que foi? (opcional)" maxLength={40} value={desc} onChange={(e) => setDesc(e.target.value)} aria-label="Descrição" />
          </div>
          {erroV && <div className="erro-campo">{erroV}</div>}
          <div style={{ display: 'flex', gap: 4, marginTop: 8, flexWrap: 'wrap' }} role="radiogroup" aria-label="Categoria">
            {CATEGORIAS_GASTO.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={c === cat} title={c} className={`cat ${c === cat ? 'on' : ''}`} onClick={() => setCat(c)}>
                <Icone nome={iconeCategoria(c)} tamanho={34} fundo={c === cat ? '#fff' : '#E4ECE6'} />
              </button>
            ))}
          </div>
          <div className="pequeno-t" style={{ marginTop: 3, opacity: 0.9 }}>{cat}</div>
          <div style={{ display: 'flex', gap: 5, marginTop: 8, flexWrap: 'wrap' }}>
            <button type="button" className={`forma ${forma === 'pix' ? 'on' : ''}`} onClick={() => setForma('pix')}>Pix</button>
            {(dados?.ks ?? []).map((k) => (
              <button key={k.id} type="button" className={`forma ${forma === k.id ? 'on' : ''}`} onClick={() => setForma(k.id)}>Cartão {k.dono}</button>
            ))}
          </div>
          {!verPara ? (
            <button type="button" className="forma" style={{ marginTop: 8, borderStyle: 'dashed' }} onClick={() => setVerPara(true)}>+ Para quem foi? (opcional)</button>
          ) : (
            <div className="fade" style={{ display: 'flex', gap: 5, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="pequeno-t">Para:</span>
              <button type="button" className={`forma ${!paraQuem ? 'on' : ''}`} onClick={() => setParaQuem(null)}>Família</button>
              {membros.map((m) => (
                <button key={m.user_id} type="button" className={`forma ${paraQuem === m.user_id ? 'on' : ''}`} onClick={() => setParaQuem(m.user_id)}>{m.nome}</button>
              ))}
            </div>
          )}
          <button type="button" className="btn destaque largo" style={{ marginTop: 10, fontSize: 14, padding: 10 }} onClick={adicionar}>Adicionar gasto</button>
        </section>
      )}

      {erro && <p className="erro">{erro}</p>}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', margin: '16px 4px 6px' }}>
        <span style={{ fontSize: 19, color: 'var(--titulo)' }}>Total {fPessoa || fCat ? 'filtrado' : 'do mês'}</span>
        <span style={{ fontSize: 23 }}><Valor v={total} /></span>
      </div>

      {carregando && !dados ? <Carregando /> : (
        <>
          <div className="pessoas">
            {membros.map((m) => {
              const p = pessoa(m.user_id), on = fPessoa === m.user_id;
              return (
                <button key={m.user_id} type="button" className={`${on ? 'on' : ''} ${fPessoa && !on ? 'fora' : ''}`} style={on ? { background: p.cor } : undefined}
                  onClick={() => setFPessoa(on ? '' : m.user_id)} aria-pressed={on}>
                  <Avatar nome={p.nome} cor={p.cor} tamanho={24} borda={on ? '#fff' : undefined} />
                  <span style={{ overflow: 'hidden' }}>{p.nome}<br /><b>{formatarBRL(porPessoa[m.user_id] ?? 0)}</b></span>
                </button>
              );
            })}
          </div>
          {porCat.length > 0 && (
            <>
              <div className="barra-cat">
                {porCat.map(([c, v]) => (
                  <button key={c} type="button" title={c} aria-label={`Filtrar ${c}`} onClick={() => setFCat(fCat === c ? '' : c)}
                    style={{ flex: v, background: COR_CAT[c] ?? 'var(--traseiro)', opacity: fCat && fCat !== c ? 0.3 : 1 }} />
                ))}
              </div>
              <div className="pequeno-t" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 10px' }}>
                {porCat.map(([c, v]) => (
                  <button key={c} type="button" onClick={() => setFCat(fCat === c ? '' : c)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', font: 'inherit', opacity: fCat && fCat !== c ? 0.45 : 1 }}>
                    <span className="quadradinho" style={{ background: COR_CAT[c] ?? 'var(--traseiro)' }} /> {c} {Math.round((v / totCat) * 100)}%
                  </button>
                ))}
                {(fPessoa || fCat) && (
                  <button type="button" onClick={() => { setFPessoa(''); setFCat(''); }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', font: 'inherit', fontWeight: 600, color: 'var(--escuro)' }}>limpar filtros ✕</button>
                )}
              </div>
            </>
          )}

          {dias.map((d) => {
            const it = lista.filter((g) => g.data === d);
            return (
              <section key={d}>
                <div className="dia-cab"><span>{rotuloDia(d)}</span><span>{formatarBRL(it.reduce((s, g) => s + Number(g.valor), 0))}</span></div>
                <div className="linhas">
                  {it.map((g) => {
                    const quem = pessoa(g.user_id);
                    const para = g.para_quem ? pessoa(g.para_quem) : null;
                    const k = dados?.ks.find((x) => x.id === g.cartao_id);
                    const pode = podeEditar && (ehAdmin || g.user_id === sessao?.userId);
                    const ab = aberto === g.id;
                    return (
                      <div key={g.id} className={`linha-wrap ${g.id === novo ? 'novo' : ''}`}>
                        <button type="button" className="linha" onClick={() => setAberto(ab ? null : g.id)} aria-expanded={ab}>
                          <Icone nome={iconeCategoria(g.categoria)} tamanho={32} fundo="var(--fundo)" />
                          <div className="meio">
                            <div style={{ fontSize: 15.5 }}>{g.descricao || g.categoria}</div>
                            <small>{g.categoria} · {k ? `Cartão ${k.dono}` : g.forma_pagamento === 'cartao' ? 'Cartão' : 'Pix'}{para ? ` · para ${para.nome}` : ''}</small>
                          </div>
                          <span style={{ fontSize: 15.5 }}>{formatarBRL(g.valor)}</span>
                          <Avatar nome={quem.nome} cor={quem.cor} tamanho={22} />
                        </button>
                        <div className={`expande ${ab ? 'aberto' : ''}`}>
                          <div><div className="dentro" style={{ paddingLeft: 49 }}>
                            <p className="pequeno-t suave" style={{ marginBottom: 6 }}>Registrado por {quem.nome}{g.fatura_competencia ? ' · entra na fatura do cartão' : ''}</p>
                            {pode && <BotaoConfirmar aoConfirmar={() => remover(g.id)} confirmar="Toque de novo para remover">Remover gasto</BotaoConfirmar>}
                          </div></div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {!lista.length && <p className="vazio">{gs.length ? 'Nenhum gasto com esses filtros.' : 'Nenhum gasto neste mês ainda.'}</p>}
        </>
      )}
    </>
  );
}
