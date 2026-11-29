import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, mensagemErro, modoDemo } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { useCarregar } from '../lib/useCarregar';
import { competenciaDe, fimDoMes, formatarBRL, mesCurto } from '../lib/format';
import { NOME_PAPEL, type Papel } from '../lib/types';
import { itensDaFatura } from '../lib/regras';
import Icone from '../components/Icone';
import { Avatar, BotaoConfirmar, Segmentado } from '../components/ui';
import { CriarOuEntrar } from './Entrada';
import { FormPerfil } from './PrimeiroAcesso';

const DESC_PAPEL: Record<Papel, string> = {
  admin: 'Pode tudo, inclusive convidar e mudar papéis.',
  membro: 'Cadastra contas, marca como pagas e registra gastos.',
  leitor: 'Acompanha tudo, mas não altera nada.',
};

export default function Familia() {
  const { familia, familias, ehAdmin, sessao, perfil, membros, pessoa, selecionarFamilia, recarregarFamilias, recarregarMembros, sair, mudou, toast, pedir } = useApp();
  const [aberto, setAberto] = useState<string | null>(null);
  const [quem, setQuem] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [outra, setOutra] = useState(false);
  const [erro, setErro] = useState('');
  const [editandoPerfil, setEditandoPerfil] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const fid = familia!.id;
  const comp = competenciaDe();

  const { dados } = useCarregar(async () => {
    const [cm, fs, gs, ks, gf] = await Promise.all([
      api.contasMes(fid, comp, comp), api.faturas(fid, comp, comp), api.gastos(fid, comp, fimDoMes(comp)), api.cartoes(fid),
      api.gastosDeFatura(fid, comp, comp),
    ]);
    return { cm, fs, gs, ks, gf };
  }, [fid, comp]);

  const contrib = useMemo(() => {
    const m: Record<string, { pagou: [string, number][]; gastos: number }> = {};
    const de = (id: string) => (m[id] ??= { pagou: [], gastos: 0 });
    if (!dados) return m;
    dados.cm.filter((c) => !c.cartao_id && c.status === 'paga' && c.pago_por).forEach((c) => de(c.pago_por!).pagou.push([c.nome, Number(c.valor)]));
    dados.fs.filter((f) => f.status === 'paga' && f.pago_por).forEach((f) => {
      const k = dados.ks.find((x) => x.id === f.cartao_id);
      const tot = itensDaFatura(f.cartao_id, comp, dados.cm, dados.gf).reduce((s, x) => s + x.valor, 0);
      de(f.pago_por!).pagou.push([`Fatura ${k?.dono ?? ''}`, tot]);
    });
    dados.gs.forEach((g) => { if (g.user_id) de(g.user_id).gastos += Number(g.valor); });
    return m;
  }, [dados]);
  const totalDe = (id: string) => (contrib[id]?.pagou.reduce((s, [, v]) => s + v, 0) ?? 0) + (contrib[id]?.gastos ?? 0);
  const max = Math.max(...membros.map((m) => totalDe(m.user_id)), 1);

  async function acao(f: () => Promise<unknown>, ok?: string) {
    setErro('');
    try { await f(); if (ok) toast(ok); } catch (e) { setErro(mensagemErro(e)); }
  }

  async function copiar() {
    const texto = `Entre na família "${familia!.nome}" no Home Finance Family: ${window.location.origin} · código ${familia!.codigo_convite}`;
    try { await navigator.clipboard.writeText(familia!.codigo_convite); setCopiado(true); setTimeout(() => setCopiado(false), 1600); }
    catch { await pedir({ titulo: 'Copie o convite', valor: texto, confirmar: 'Fechar' }); }
  }
  async function compartilhar() {
    const texto = `Entre na família "${familia!.nome}" no Home Finance Family. Código: ${familia!.codigo_convite}`;
    if (navigator.share) { try { await navigator.share({ title: 'Home Finance Family', text: texto, url: window.location.origin }); } catch { /* cancelado */ } }
    else window.open(`https://wa.me/?text=${encodeURIComponent(`${texto} ${window.location.origin}`)}`, '_blank');
  }

  return (
    <>
      <div className="titulo-pagina">
        <h1>{familia!.nome}</h1>
        {ehAdmin && <button className="btn pequeno" onClick={async () => {
          const nome = (await pedir({ titulo: 'Renomear família', rotulo: 'Novo nome', valor: familia!.nome }))?.trim();
          if (nome) acao(async () => { await api.renomearFamilia(fid, nome); await recarregarFamilias(); }, 'Nome atualizado');
        }}>Renomear</button>}
      </div>
      {erro && <p className="erro">{erro}</p>}

      <section className="convite">
        <div style={{ fontSize: 17, position: 'relative' }}>Convide para a família</div>
        <div className="pequeno-t" style={{ opacity: 0.92, margin: '2px 0 10px' }}>Quem entrar com o código chega como Membro.</div>
        <div className={`codigo-grande ${copiado ? 'pop' : ''}`}>{familia!.codigo_convite}</div>
        <div style={{ display: 'flex', gap: 8, marginTop: 10, position: 'relative', zIndex: 1 }}>
          <button className="btn" style={{ flex: 1, background: '#fff' }} onClick={copiar}>{copiado ? 'Copiado ✓' : 'Copiar código'}</button>
          <button className="btn destaque" style={{ flex: 1 }} onClick={compartilhar}>Compartilhar convite</button>
        </div>
        {ehAdmin && (
          <button className="btn pequeno" style={{ marginTop: 8, background: 'none', color: '#fff', position: 'relative' }}
            onClick={() => acao(async () => { await api.novoCodigo(fid); await recarregarFamilias(); }, 'Novo código gerado. O anterior parou de funcionar.')}>
            Gerar novo código
          </button>
        )}
      </section>

      <h2 className="secao">Membros</h2>
      <div className="linhas">
        {membros.map((m) => {
          const p = pessoa(m.user_id), eu = m.user_id === sessao?.userId, ab = aberto === m.user_id;
          const podeAbrir = ehAdmin || eu;
          return (
            <div key={m.user_id} className="linha-wrap">
              <button type="button" className="linha" onClick={() => podeAbrir && setAberto(ab ? null : m.user_id)} aria-expanded={ab} style={{ cursor: podeAbrir ? 'pointer' : 'default' }}>
                <Avatar nome={p.nome} cor={p.cor} tamanho={38} />
                <div className="meio"><div>{p.nome}{eu && <small> (você)</small>}</div><small>{NOME_PAPEL[m.papel]}</small></div>
                {podeAbrir && <span className="sans suave">{ab ? '▴' : '▾'}</span>}
              </button>
              <div className={`expande ${ab ? 'aberto' : ''}`}>
                <div><div className="dentro" style={{ paddingLeft: 10 }}>
                  {ehAdmin && (
                    <Segmentado opcoes={[['admin', 'Admin'], ['membro', 'Membro'], ['leitor', 'Só visualiza']]} valor={m.papel} rotulo={`Papel de ${p.nome}`}
                      aoMudar={(v) => acao(async () => { await api.mudarPapel(fid, m.user_id, v); await recarregarMembros(); if (eu) await recarregarFamilias(); }, `${p.nome} agora é ${NOME_PAPEL[v]}`)} />
                  )}
                  <p className="pequeno-t suave" style={{ margin: '6px 2px' }}>{DESC_PAPEL[m.papel]}</p>
                  <BotaoConfirmar confirmar="Toque de novo para confirmar"
                    aoConfirmar={() => acao(async () => { await api.removerMembro(fid, m.user_id); if (eu) await recarregarFamilias(); else await recarregarMembros(); }, eu ? 'Você saiu da família' : `${p.nome} saiu da família`)}>
                    {eu ? 'Sair desta família' : 'Remover da família'}
                  </BotaoConfirmar>
                </div></div>
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="secao">Quem pagou o quê em {mesCurto(comp, false)}</h2>
      <section className="cartao-branco">
        {membros.map((m) => {
          const p = pessoa(m.user_id), t = totalDe(m.user_id), ab = quem === m.user_id;
          return (
            <button key={m.user_id} type="button" onClick={() => setQuem(ab ? null : m.user_id)} aria-expanded={ab}
              style={{ display: 'block', width: '100%', background: 'none', border: 'none', textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit', marginBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16 }}>
                <Avatar nome={p.nome} cor={p.cor} tamanho={24} /><span style={{ flex: 1 }}>{p.nome}</span><span>{formatarBRL(t)}</span>
              </div>
              <div style={{ height: 8, borderRadius: 9, background: 'var(--fundo)', margin: '5px 0 0 32px', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${(t / max) * 100}%`, background: p.cor, borderRadius: 9, transition: 'width .6s' }} />
              </div>
              <div className={`expande ${ab ? 'aberto' : ''}`}>
                <div><div className="pequeno-t" style={{ margin: '6px 0 0 32px', lineHeight: 1.6 }}>
                  {(contrib[m.user_id]?.pagou ?? []).map(([n, v], j) => (
                    <div key={j} style={{ display: 'flex', justifyContent: 'space-between' }}><span>Pagou {n}</span><span>{formatarBRL(v)}</span></div>
                  ))}
                  <div style={{ display: 'flex', justifyContent: 'space-between', opacity: 0.8 }}><span>Gastos do dia a dia</span><span>{formatarBRL(contrib[m.user_id]?.gastos ?? 0)}</span></div>
                </div></div>
              </div>
            </button>
          );
        })}
        <p className="pequeno-t suave">Toque numa pessoa para ver o detalhe. Conta quem marcou cada conta como paga e quem registrou cada gasto.</p>
      </section>

      <h2 className="secao">Minhas famílias</h2>
      <div className="linhas">
        {familias.map((f) => (
          <button key={f.id} type="button" className="linha linha-wrap" onClick={() => { selecionarFamilia(f.id); mudou(); }}>
            <Icone nome="familia" tamanho={30} fundo="var(--claro)" />
            <span className="meio" style={{ fontSize: 16 }}>{f.nome}</span>
            {f.id === fid ? <span className="pequeno-t" style={{ color: 'var(--escuro)', fontWeight: 600 }}>✓ atual</span> : <span className="pequeno-t suave">trocar</span>}
          </button>
        ))}
        <button type="button" className="linha" style={{ border: '1.5px dashed var(--traseiro)', borderRadius: 14 }} onClick={() => setOutra(!outra)}>
          <Icone nome="casa" tamanho={30} fundo="var(--claro)" /><span className="meio" style={{ fontSize: 16 }}>Criar ou entrar em outra família</span>
        </button>
        {outra && <div className="fade"><CriarOuEntrar aoConcluir={() => { setOutra(false); toast('Pronto! Você já está na nova família.'); }} /></div>}
      </div>

      <h2 className="secao">Conta</h2>
      <div className="linha-wrap">
        <div className="linha" style={{ cursor: 'default' }}>
          <Avatar nome={perfil?.nome ?? '?'} cor={pessoa(sessao?.userId).cor} tamanho={38} />
          <div className="meio"><div>{perfil?.nome}</div><small>{sessao?.email}</small></div>
          <button className="link-btn" onClick={() => setEditandoPerfil(true)}>Editar</button>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn" style={{ flex: 1 }} onClick={sair}>Sair do app</button>
        {ehAdmin && (
          <button className="btn perigo" style={{ flex: 1, background: 'transparent', outline: '1.5px solid var(--atrasada)', outlineOffset: -1.5 }}
            onClick={async () => {
              const nome = await pedir({ titulo: 'Excluir família', perigo: true, confirmar: 'Excluir para sempre',
                mensagem: `Isso apaga todas as contas, cartões e gastos de "${familia!.nome}" e não pode ser desfeito. Digite o nome da família para confirmar.`, valor: '' });
              if (nome?.trim() === familia!.nome) acao(async () => { await api.excluirFamilia(fid); await recarregarFamilias(); }, 'Família excluída');
            }}>Excluir família</button>
        )}
      </div>
      <button className="link-btn" style={{ alignSelf: 'center', marginTop: 14, color: 'var(--perigo)', textDecoration: 'underline' }}
        onClick={() => setExcluindo(true)}>Excluir minha conta</button>
      <Link to="/privacidade" className="pequeno-t" style={{ alignSelf: 'center', marginTop: 10, color: 'var(--escuro)' }}>Política de Privacidade</Link>

      {editandoPerfil && (
        <div className="fundo-dialogo" onClick={() => setEditandoPerfil(false)}>
          <div className="folha pop" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <FormPerfil editar aoConcluir={() => setEditandoPerfil(false)} />
          </div>
        </div>
      )}
      {excluindo && <ExcluirConta aoFechar={() => setExcluindo(false)} />}
      {modoDemo && api.restaurarDemo && (
        <button className="btn pequeno" style={{ marginTop: 14, alignSelf: 'center' }}
          onClick={() => { api.restaurarDemo!(); recarregarFamilias(); recarregarMembros(); mudou(); toast('Dados de exemplo restaurados'); }}>
          Restaurar dados de exemplo
        </button>
      )}
    </>
  );
}

/** Excluir minha conta (opção A: os registros ficam na família como "Ex-membro") */
function ExcluirConta({ aoFechar }: { aoFechar: () => void }) {
  const { setContaExcluida } = useApp();
  const [bloqueio, setBloqueio] = useState<string[] | null>(null);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    api.familiasSoEuAdmin().then(setBloqueio).catch((e) => { setBloqueio([]); setErro(mensagemErro(e)); });
  }, []);

  async function excluir() {
    if (texto.trim().toUpperCase() !== 'EXCLUIR') { setErro('Digite EXCLUIR para confirmar'); return; }
    setExcluindo(true); setErro('');
    try {
      await api.excluirMinhaConta();
      setContaExcluida(true);
    } catch (e) { setErro(mensagemErro(e)); setExcluindo(false); }
  }

  return (
    <div className="fundo-dialogo" onClick={aoFechar}>
      <div className="folha pop" role="dialog" aria-modal="true" aria-labelledby="exc-tit" onClick={(e) => e.stopPropagation()}>
        {bloqueio === null ? <p className="pequeno-t">Verificando…</p> : bloqueio.length > 0 ? (
          <>
            <div id="exc-tit" style={{ fontSize: 23 }}>Antes de excluir</div>
            <div className="item-aviso"><span aria-hidden>⚠️</span><span>Você é o <b>único administrador</b> de <b>{bloqueio.join(', ')}</b>. Para a família não ficar sem ninguém no comando, faça antes uma destas opções:</span></div>
            <div className="item-aviso"><span aria-hidden>•</span><span>Em <b>Membros</b>, passe o papel de Administrador para outra pessoa; <b>ou</b></span></div>
            <div className="item-aviso"><span aria-hidden>•</span><span><b>Exclua a família</b>, se ninguém mais usa.</span></div>
            <button className="btn primario largo" style={{ marginTop: 16 }} onClick={aoFechar}>Entendi</button>
          </>
        ) : (
          <>
            <div id="exc-tit" style={{ fontSize: 23 }}>Excluir minha conta</div>
            <p className="pequeno-t suave">Isso não pode ser desfeito.</p>
            <div className="item-aviso"><span aria-hidden>🚪</span><span>Você sai de <b>todas as famílias</b>.</span></div>
            <div className="item-aviso"><span aria-hidden>🗑️</span><span>Seu <b>login, nome e e-mail são apagados</b>.</span></div>
            <div className="item-aviso"><span aria-hidden>📒</span><span>As contas e os gastos que você registrou <b>continuam na família</b>, sem o seu nome (aparecem como “Ex-membro”), para não bagunçar o histórico de todos.</span></div>
            <label className="campo" htmlFor="conf-exc">Para confirmar, digite <b>EXCLUIR</b></label>
            <input id="conf-exc" className={`input ${erro ? 'ruim' : ''}`} value={texto} autoComplete="off" onChange={(e) => { setTexto(e.target.value); setErro(''); }} />
            {erro && <div className="erro-campo">{erro}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button className="btn" style={{ flex: 1 }} onClick={aoFechar}>Cancelar</button>
              <button className="btn armado" style={{ flex: 1 }} onClick={excluir} disabled={excluindo}>{excluindo ? 'Excluindo…' : 'Excluir para sempre'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
