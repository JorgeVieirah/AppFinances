import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, mensagemErro } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { useCarregar } from '../lib/useCarregar';
import { competenciaDe, diaMes, formatarBRL, hojeISO, mesCurto, somarMeses } from '../lib/format';
import { diaNoMes, itensDaFatura, parcelaNoMes, projetarFatura, situacao } from '../lib/regras';
import Icone from '../components/Icone';
import { CartaoVisual, Carregando, NavegaMes, Selo, Valor } from '../components/ui';

const CORES_ITENS = ['var(--escuro)', 'var(--destaque)', 'var(--cabecalho)', '#9A7B62', '#B9A27F', 'var(--traseiro)'];

export default function Cartoes() {
  const { familia, podeEditar, pessoa, mudou, toast } = useApp();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const comp = params.get('m') ?? competenciaDe();
  const [proj, setProj] = useState(0);
  const [erro, setErro] = useState('');
  const fid = familia!.id;

  const { dados, carregando } = useCarregar(async () => {
    const ate = somarMeses(comp, 4);
    await api.gerarMes(fid, comp);
    const [ks, contas, cm, gf, fs] = await Promise.all([
      api.cartoes(fid), api.contas(fid), api.contasMes(fid, comp, ate), api.gastosDeFatura(fid, comp, ate), api.faturas(fid, comp, comp),
    ]);
    return { ks, contas, cm, gf, fs };
  }, [fid, comp]);

  const ks = dados?.ks ?? [];
  const k = ks.find((x) => x.id === params.get('c')) ?? ks.find((x) => x.ativo) ?? ks[0];

  const fatura = useMemo(() => (k && dados ? itensDaFatura(k.id, comp, dados.cm, dados.gf) : []), [k, dados, comp]);
  const total = fatura.reduce((s, x) => s + x.valor, 0);
  const f = dados?.fs.find((x) => x.cartao_id === k?.id && x.competencia === comp);
  const venc = k ? diaNoMes(comp, k.dia_vencimento) : '';
  const sit = situacao(f?.status ?? 'pendente', venc, hojeISO());

  const parcelados = useMemo(() => (k && dados ? dados.contas
    .filter((c) => c.cartao_id === k.id && c.tipo === 'parcelada')
    .map((c) => ({ c, n: parcelaNoMes(c, comp) }))
    .filter((x) => x.n !== null) : []), [k, dados, comp]);

  const projecao = useMemo(() => {
    if (!k || !dados) return [];
    return [1, 2, 3, 4].map((m) => {
      const c = somarMeses(comp, m);
      const extras = itensDaFatura(k.id, c, dados.cm.filter((x) => !x.conta_id), dados.gf);
      const itens = projetarFatura(k, c, dados.contas, extras);
      return { comp: c, itens, total: itens.reduce((s, x) => s + x.valor, 0) };
    });
  }, [k, dados, comp]);
  const maxProj = Math.max(...projecao.map((p) => p.total), 1);

  const trocar = (mud: Record<string, string>) => setParams((p) => { Object.entries(mud).forEach(([a, b]) => p.set(a, b)); return p; }, { replace: true });

  async function pagar() {
    if (!k) return;
    setErro('');
    try {
      const pagar = f?.status !== 'paga';
      await api.pagarFatura(k.id, comp, pagar);
      toast(pagar ? 'Fatura marcada como paga' : 'Pagamento desfeito');
      mudou();
    } catch (e) { setErro(mensagemErro(e)); }
  }

  return (
    <>
      <div className="titulo-pagina">
        <h1>Meus cartões</h1>
        {podeEditar && <Link to="/cartoes/novo" className="btn pilula-btn" style={{ background: 'var(--claro)' }}>+ Novo</Link>}
      </div>

      {carregando && !dados ? <Carregando /> : !k ? (
        <div className="cartao-branco vazio" style={{ marginTop: 16 }}>
          <Icone nome="cartao" tamanho={48} fundo="var(--claro)" />
          <span>Nenhum cartão cadastrado ainda.</span>
          {podeEditar && <Link to="/cartoes/novo" className="btn primario">Cadastrar cartão</Link>}
        </div>
      ) : (
        <>
          <div className="chips" style={{ margin: '12px 0' }}>
            {ks.map((x) => (
              <button key={x.id} type="button" className="chip" onClick={() => { trocar({ c: x.id }); setProj(0); }}
                style={x.id === k.id ? { background: x.cor, borderColor: x.cor, color: '#fff' } : { opacity: x.ativo ? 1 : 0.6 }}>
                {x.dono} · {x.banco}{x.ativo ? '' : ' (arquivado)'}
              </button>
            ))}
          </div>

          <div key={k.id} className="fade"><CartaoVisual c={k} /></div>
          {podeEditar && (
            <button className="btn pequeno" style={{ alignSelf: 'flex-end', marginTop: 8, background: 'none', color: 'var(--escuro)' }}
              onClick={() => navigate(`/cartoes/${k.id}`)}>Editar cartão</button>
          )}

          {erro && <p className="erro">{erro}</p>}

          <section className="cartao-branco" style={{ marginTop: 8 }}>
            <NavegaMes pequeno comp={comp} rotulo={`Fatura de ${mesCurto(comp)}`} aoMudar={(d) => { trocar({ m: somarMeses(comp, d) }); setProj(0); }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginTop: 8 }}>
              <div>
                <div className="pequeno-t suave">vence {diaMes(venc)}{f?.status === 'paga' && f.pago_por ? ` · paga por ${pessoa(f.pago_por).nome}` : ''}</div>
                <div style={{ fontSize: 30, lineHeight: 1.1 }}><Valor v={total} /></div>
              </div>
              {total > 0 && <Selo situacao={sit} />}
            </div>
            {fatura.length > 0 ? (
              <>
                <div className="barra-composta">
                  {fatura.map((x, j) => <div key={j} style={{ flex: x.valor, background: CORES_ITENS[j % CORES_ITENS.length] }} />)}
                </div>
                {fatura.map((x, j) => (
                  <div key={j} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderTop: j ? '1px solid var(--fundo)' : 'none' }}>
                    <span className="quadradinho" style={{ width: 9, height: 9, background: CORES_ITENS[j % CORES_ITENS.length] }} />
                    <span style={{ flex: 1, fontSize: 15.5, lineHeight: 1.15 }}>{x.nome}<br /><small className="pequeno-t suave">{x.detalhe}</small></span>
                    <span style={{ fontSize: 15.5 }}>{formatarBRL(x.valor)}</span>
                  </div>
                ))}
                {podeEditar && (
                  <button className={`btn largo ${f?.status === 'paga' ? 'contorno' : 'primario'}`} style={{ marginTop: 10 }} onClick={pagar}>
                    {f?.status === 'paga' ? 'Desfazer pagamento' : 'Pagar fatura'}
                  </button>
                )}
              </>
            ) : <p className="vazio">Nada nesta fatura.</p>}
          </section>

          <section className="cartao-claro" style={{ marginTop: 14 }}>
            <div style={{ fontSize: 20, marginBottom: 4 }}>Parcelamentos em andamento</div>
            {parcelados.length ? parcelados.map(({ c, n }) => (
              <div key={c.id} style={{ marginTop: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15.5 }}><span>{c.nome}</span><span>{n}/{c.parcelas_total}</span></div>
                <div className="parcelas-barras">
                  {Array.from({ length: c.parcelas_total! }, (_, j) => <span key={j} className={j < n! ? 'on' : ''} />)}
                </div>
                <div className="pequeno-t suave">
                  {n === c.parcelas_total ? 'Última parcela!' : `faltam ${c.parcelas_total! - n!} × ${formatarBRL(c.valor_previsto)} = ${formatarBRL((c.parcelas_total! - n!) * c.valor_previsto)}`}
                </div>
              </div>
            )) : <p className="pequeno-t" style={{ marginTop: 4 }}>Nenhuma compra parcelada neste cartão.</p>}
          </section>

          <section className="cartao-branco" style={{ marginTop: 14 }}>
            <div style={{ fontSize: 20 }}>Próximas faturas</div>
            <p className="pequeno-t suave" style={{ marginBottom: 6 }}>Só o que já está comprometido. Toque num mês.</p>
            <div className="proj">
              {projecao.map((p, j) => (
                <button key={p.comp} type="button" onClick={() => setProj(j)} aria-label={`${mesCurto(p.comp)}: ${formatarBRL(p.total)}`}>
                  <span style={{ fontWeight: 600, fontSize: 10.5 }}>{Math.round(p.total)}</span>
                  <span className="b" style={{ height: Math.max(4, (p.total / maxProj) * 64), background: j === proj ? k.cor : undefined }} />
                  <span style={{ fontWeight: j === proj ? 700 : 400 }}>{mesCurto(p.comp, false)}</span>
                </button>
              ))}
            </div>
            <div key={proj} className="fade pequeno-t" style={{ marginTop: 8, lineHeight: 1.6 }}>
              {projecao[proj]?.itens.length ? projecao[proj].itens.map((x, j) => (
                <div key={j} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span>{x.nome} <span className="suave">{x.detalhe}</span></span><span>{formatarBRL(x.valor)}</span>
                </div>
              )) : <span className="suave">Nada comprometido em {mesCurto(projecao[proj]?.comp ?? comp)}.</span>}
            </div>
          </section>
        </>
      )}
    </>
  );
}
