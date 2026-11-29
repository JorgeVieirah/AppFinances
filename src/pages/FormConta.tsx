import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, mensagemErro } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { useCarregar } from '../lib/useCarregar';
import { competenciaDe, diaMes, formatarBRL, hojeISO, lerValor, mesCurto, somarMeses, valorParaCampo } from '../lib/format';
import { competenciaFatura, diaNoMes, primeiraCompetencia } from '../lib/regras';
import { CATEGORIAS_CONTA, iconeCategoria, NOME_FORMA, type Forma, type TipoMes } from '../lib/types';
import Icone from '../components/Icone';
import { Avatar, BotaoConfirmar, Carregando, Pilula, Segmentado } from '../components/ui';

interface Campos {
  nome: string; valor: string; categoria: string; forma: Forma; cartao: string; tipo: TipoMes;
  dia: string; n: number; ini: number; data: string; compra: string; obs: string; dono: string;
}

export default function FormConta() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const ehAvulsaExistente = params.get('avulsa') === '1';
  const { familia, membros, pessoa, mudou, toast } = useApp();
  const navigate = useNavigate();
  const fid = familia!.id;
  const hoje = hojeISO();
  const compParam = params.get('m');
  const dataPadrao = compParam && compParam !== competenciaDe(hoje) ? diaNoMes(compParam, Number(hoje.slice(8, 10))) : hoje;

  const [c, setC] = useState<Campos>({
    nome: '', valor: '', categoria: 'Moradia', forma: 'pix', cartao: '', tipo: params.get('tipo') === 'avulsa' ? 'avulsa' : 'fixa',
    dia: '10', n: 10, ini: 1, data: dataPadrao, compra: hoje, obs: '', dono: '',
  });
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [pop, setPop] = useState(0);
  const [pronto, setPronto] = useState(!id);

  const { dados: cartoes } = useCarregar(() => api.cartoes(fid), [fid]);
  const ativos = (cartoes ?? []).filter((k) => k.ativo || k.id === c.cartao);
  const k = ativos.find((x) => x.id === c.cartao);

  // carrega para edição
  useEffect(() => {
    if (!id) return;
    (async () => {
      if (ehAvulsaExistente) {
        const m = params.get('m') ?? competenciaDe();
        const rows = await api.contasMes(fid, somarMeses(m, -1), somarMeses(m, 1));
        const x = rows.find((r) => r.id === id);
        if (x) setC((s) => ({ ...s, nome: x.nome, valor: valorParaCampo(x.valor), categoria: x.categoria, forma: x.forma_pagamento,
          cartao: x.cartao_id ?? '', tipo: 'avulsa', data: x.vencimento, compra: x.data_compra ?? x.vencimento, obs: x.observacao ?? '', dono: x.dono_id ?? '' }));
      } else {
        const x = (await api.contas(fid)).find((r) => r.id === id);
        if (x) setC((s) => ({ ...s, nome: x.nome, valor: valorParaCampo(x.valor_previsto), categoria: x.categoria, forma: x.forma_pagamento,
          cartao: x.cartao_id ?? '', tipo: x.tipo, dia: String(x.dia_vencimento ?? 10), n: x.parcelas_total ?? 10, ini: x.parcela_inicial,
          compra: x.data_compra ?? hoje, obs: x.observacao ?? '', dono: x.dono_id ?? '' }));
      }
      setPronto(true);
    })();
  }, [id, ehAvulsaExistente, fid, params, hoje]);

  // escolhe o primeiro cartão ao trocar para "cartão"
  useEffect(() => {
    if (c.forma === 'cartao' && !c.cartao && ativos[0]) setC((s) => ({ ...s, cartao: ativos[0].id }));
  }, [c.forma, c.cartao, ativos]);

  const muda = <K extends keyof Campos>(campo: K, v: Campos[K]) => {
    setC((s) => {
      const novo = { ...s, [campo]: v };
      if (campo === 'n' && novo.ini > novo.n) novo.ini = novo.n;
      return novo;
    });
    setErros((e) => ({ ...e, [campo]: '' }));
  };

  const valor = lerValor(c.valor);
  const valorOk = !Number.isNaN(valor) && valor > 0;
  const restantes = c.n - c.ini + 1;

  const resumo = useMemo(() => {
    const vs = valorOk ? formatarBRL(valor) : 'R$ —';
    if (c.forma === 'cartao') {
      if (!k) return <>Escolha um cartão.</>;
      const fat = competenciaFatura(k.dia_fechamento, k.dia_vencimento, c.compra || hoje);
      if (c.tipo === 'fixa') return <>Cobrada todo mês no cartão de {k.dono}, na fatura que vence dia <b>{k.dia_vencimento}</b>.</>;
      if (c.tipo === 'parcelada') return <>{restantes}× de {vs} no cartão de {k.dono}: da fatura de <b>{mesCurto(fat)}</b> até <b>{mesCurto(somarMeses(fat, restantes - 1))}</b>.{valorOk && <> Total restante {formatarBRL(valor * restantes)}.</>}</>;
      return <>Entra na fatura de <b>{mesCurto(fat)}</b> do cartão de {k.dono} (vence dia {k.dia_vencimento}).</>;
    }
    if (c.tipo === 'fixa') return <>Aparece todo mês, vencendo no dia <b>{c.dia || '?'}</b>.</>;
    if (c.tipo === 'parcelada') {
      const p = primeiraCompetencia({ forma_pagamento: c.forma, data_compra: null, dia_vencimento: Number(c.dia) || 1 }, undefined, hoje);
      return <>{restantes}× de {vs}, de <b>{mesCurto(p)}</b> até <b>{mesCurto(somarMeses(p, restantes - 1))}</b>, todo dia {c.dia || '?'}.{valorOk && <> Total restante {formatarBRL(valor * restantes)}.</>}</>;
    }
    return <>Só uma vez, vence em <b>{c.data.split('-').reverse().join('/')}</b>.</>;
  }, [c, k, valor, valorOk, restantes, hoje]);

  const vencePrevia = (() => {
    if (c.forma === 'cartao' && k) {
      if (c.tipo === 'fixa') return `fatura · dia ${k.dia_vencimento}`;
      return `fatura ${mesCurto(competenciaFatura(k.dia_fechamento, k.dia_vencimento, c.compra || hoje))}`;
    }
    return c.tipo === 'avulsa' ? `vence ${diaMes(c.data)}` : `vence dia ${String(c.dia || '?').padStart(2, '0')}`;
  })();
  const donoP = c.dono ? pessoa(c.dono) : null;

  async function salvar() {
    const e: Record<string, string> = {};
    if (!c.nome.trim()) e.nome = 'Dê um nome para a conta';
    if (!valorOk) e.valor = 'Informe um valor maior que zero';
    if (c.forma === 'cartao' && !c.cartao) e.cartao = 'Escolha o cartão';
    if (c.forma !== 'cartao' && c.tipo !== 'avulsa') { const d = Number(c.dia); if (!Number.isInteger(d) || d < 1 || d > 31) e.dia = 'Use um dia entre 1 e 31'; }
    if (c.forma !== 'cartao' && c.tipo === 'avulsa' && !c.data) e.data = 'Escolha a data';
    if (c.forma === 'cartao' && c.tipo !== 'fixa' && !c.compra) e.compra = 'Escolha a data da compra';
    setErros(e);
    if (Object.keys(e).length) return;

    setSalvando(true); setErro('');
    const cartao_id = c.forma === 'cartao' ? c.cartao : null;
    const dono_id = c.dono || null;
    const observacao = c.obs.trim() || null;
    try {
      if (c.tipo === 'avulsa') {
        if (ehAvulsaExistente && id) {
          await api.atualizarContaMes(id, { nome: c.nome.trim(), valor, categoria: c.categoria, observacao, dono_id });
        } else {
          await api.criarAvulsa({
            familia_id: fid, nome: c.nome.trim(), categoria: c.categoria, valor,
            vencimento: c.forma === 'cartao' ? c.compra : c.data, forma_pagamento: c.forma, cartao_id,
            data_compra: c.forma === 'cartao' ? c.compra : null, observacao, dono_id,
          });
        }
      } else {
        await api.salvarConta({
          familia_id: fid, nome: c.nome.trim(), categoria: c.categoria, valor_previsto: valor,
          dia_vencimento: c.forma === 'cartao' ? null : Number(c.dia), tipo: c.tipo, forma_pagamento: c.forma, cartao_id,
          parcelas_total: c.tipo === 'parcelada' ? c.n : null, parcela_inicial: c.tipo === 'parcelada' ? c.ini : 1,
          data_compra: c.forma === 'cartao' && c.tipo === 'parcelada' ? c.compra : null, observacao, dono_id,
        }, id);
      }
      setPop((p) => p + 1);
      toast(`${c.nome.trim()} salva`);
      mudou();
      setTimeout(() => navigate(-1), 350);
    } catch (err) { setErro(mensagemErro(err)); } finally { setSalvando(false); }
  }

  async function excluir() {
    try {
      if (ehAvulsaExistente) await api.excluirContaMes(id!); else await api.excluirConta(id!);
      toast('Conta excluída'); mudou(); navigate(-1);
    } catch (err) { setErro(mensagemErro(err)); }
  }

  if (!pronto) return <Carregando />;
  const editando = Boolean(id);
  const tipos: [TipoMes, string][] = ehAvulsaExistente ? [['avulsa', c.forma === 'cartao' ? 'À vista' : 'Avulsa']]
    : editando ? [['fixa', 'Fixa'], ['parcelada', 'Parcelada']]
      : [['fixa', 'Fixa'], ['parcelada', 'Parcelada'], ['avulsa', c.forma === 'cartao' ? 'À vista' : 'Avulsa']];
  const travado = ehAvulsaExistente;

  return (
    <>
      <div className="titulo-pagina">
        <button className="voltar" onClick={() => navigate(-1)}>‹ Voltar</button>
        <h1 style={{ fontSize: 26 }}>{editando ? 'Editar conta' : 'Nova conta'}</h1>
        <span style={{ width: 50 }} />
      </div>

      <div key={pop} className={`cc ${pop ? 'pop' : ''}`} style={{ position: 'relative', left: 0, right: 0, height: 'auto', marginTop: 12 }}>
        <div className="pequeno-t" style={{ opacity: 0.75, marginBottom: 6 }}>Prévia no carrossel</div>
        <div className="cc-topo">
          <div className="cc-nome">
            <Icone nome={iconeCategoria(c.categoria)} tamanho={30} fundo="var(--fundo)" />
            <span>{c.nome.trim() || <span className="apagado">Nome da conta</span>}<br />{vencePrevia}</span>
          </div>
          <div className="cc-valor"><div style={{ fontSize: 21 }}>{valorOk ? formatarBRL(valor) : 'R$ 0,00'}</div></div>
        </div>
        <div className="chips" style={{ gap: 5, marginTop: 9 }}>
          <Pilula icone={c.tipo === 'fixa' ? 'fixa' : c.tipo === 'parcelada' ? 'parcela' : 'contas'} className="claro">
            {c.tipo === 'fixa' ? 'Conta fixa' : c.tipo === 'parcelada' ? `Parcela ${c.ini} de ${c.n}` : c.forma === 'cartao' ? 'À vista' : 'Avulsa'}
          </Pilula>
          <Pilula icone={c.forma} className="claro">{c.forma === 'cartao' && k ? `Cartão de ${k.dono}` : NOME_FORMA[c.forma]}</Pilula>
          {donoP ? <span className="pilula" style={{ background: '#fff' }}><Avatar nome={donoP.nome} cor={donoP.cor} tamanho={16} />De {donoP.nome}</span>
            : <Pilula icone="familia" className="branco">Da família</Pilula>}
        </div>
        {c.obs.trim() && <div className="cc-obs" style={{ marginTop: 7 }}>“{c.obs.trim()}”</div>}
      </div>

      <label className="campo" htmlFor="nome">Nome</label>
      <input id="nome" className={`input ${erros.nome ? 'ruim' : ''}`} value={c.nome} onChange={(e) => muda('nome', e.target.value)} placeholder="Conta de luz" maxLength={60} />
      {erros.nome && <div className="erro-campo">{erros.nome}</div>}

      <label className="campo" htmlFor="valor">{c.tipo === 'parcelada' ? 'Valor de cada parcela' : c.tipo === 'fixa' ? 'Valor previsto por mês' : 'Valor'}</label>
      <input id="valor" className={`input ${erros.valor ? 'ruim' : ''}`} inputMode="decimal" value={c.valor} onChange={(e) => muda('valor', e.target.value)} placeholder="0,00" />
      {erros.valor && <div className="erro-campo">{erros.valor}</div>}

      <label className="campo">Categoria</label>
      <div className="tiles" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
        {CATEGORIAS_CONTA.map((cat) => (
          <button key={cat} type="button" className={`tile ${cat === c.categoria ? 'on' : ''}`} onClick={() => muda('categoria', cat)} aria-pressed={cat === c.categoria}>
            <Icone nome={iconeCategoria(cat)} tamanho={28} fundo={cat === c.categoria ? '#fff' : 'var(--fundo)'} />{cat}
          </button>
        ))}
      </div>

      <label className="campo">Como vai pagar</label>
      <div className="tiles" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
        {(['pix', 'boleto', 'cartao'] as Forma[]).map((f) => (
          <button key={f} type="button" disabled={travado} className={`tile ${f === c.forma ? 'on' : ''}`} style={{ padding: '10px 4px', fontWeight: 600 }}
            onClick={() => muda('forma', f)} aria-pressed={f === c.forma}>
            <Icone nome={f} tamanho={32} fundo={f === c.forma ? '#fff' : 'var(--fundo)'} />{NOME_FORMA[f]}
          </button>
        ))}
      </div>

      {c.forma === 'cartao' && (
        <>
          <label className="campo">Qual cartão</label>
          <div className="chips">
            {ativos.map((x) => (
              <button key={x.id} type="button" disabled={travado} className="chip" onClick={() => muda('cartao', x.id)}
                style={x.id === c.cartao ? { background: x.cor, borderColor: x.cor, color: '#fff' } : undefined}>
                {x.dono} · {x.banco} ·{x.final}
              </button>
            ))}
            {!travado && <Link to="/cartoes/novo" className="chip tracejado" style={{ textDecoration: 'none' }}>+ Novo cartão</Link>}
          </div>
          {erros.cartao && <div className="erro-campo">{erros.cartao}</div>}
        </>
      )}

      <label className="campo">Tipo</label>
      <Segmentado opcoes={tipos} valor={c.tipo} aoMudar={(t) => muda('tipo', t)} rotulo="Tipo da conta" />

      {c.tipo === 'parcelada' && (
        <>
          <div className="grade-2">
            <div>
              <label className="campo">Nº de parcelas</label>
              <div className="stepper"><button type="button" onClick={() => muda('n', Math.max(2, c.n - 1))}>−</button><b>{c.n}</b><button type="button" onClick={() => muda('n', Math.min(120, c.n + 1))}>+</button></div>
            </div>
            <div>
              <label className="campo">Começa na parcela</label>
              <div className="stepper"><button type="button" onClick={() => muda('ini', Math.max(1, c.ini - 1))}>−</button><b>{c.ini}</b><button type="button" onClick={() => muda('ini', Math.min(c.n, c.ini + 1))}>+</button></div>
            </div>
          </div>
          <p className="ajuda">Já pagou algumas? Ajuste “começa na parcela”.</p>
        </>
      )}

      {c.forma === 'cartao' && c.tipo !== 'fixa' && (
        <>
          <label className="campo" htmlFor="compra">Data da compra</label>
          <input id="compra" type="date" disabled={travado} className={`input ${erros.compra ? 'ruim' : ''}`} value={c.compra} onChange={(e) => muda('compra', e.target.value)} />
          {erros.compra && <div className="erro-campo">{erros.compra}</div>}
        </>
      )}
      {c.forma !== 'cartao' && c.tipo !== 'avulsa' && (
        <>
          <label className="campo" htmlFor="dia">Vence todo dia</label>
          <input id="dia" className={`input ${erros.dia ? 'ruim' : ''}`} inputMode="numeric" maxLength={2} style={{ width: 90 }} value={c.dia} onChange={(e) => muda('dia', e.target.value.replace(/\D/g, ''))} />
          {erros.dia && <div className="erro-campo">{erros.dia}</div>}
        </>
      )}
      {c.forma !== 'cartao' && c.tipo === 'avulsa' && (
        <>
          <label className="campo" htmlFor="data">Data de vencimento</label>
          <input id="data" type="date" disabled={travado} className={`input ${erros.data ? 'ruim' : ''}`} value={c.data} onChange={(e) => muda('data', e.target.value)} />
          {erros.data && <div className="erro-campo">{erros.data}</div>}
        </>
      )}
      {travado && <p className="ajuda">Para mudar a forma de pagamento ou a data de uma conta avulsa, exclua e lance de novo.</p>}
      <div className="info">{resumo}</div>

      <label className="campo">De quem é a conta</label>
      <div className="chips">
        <button type="button" className={`chip ${!c.dono ? 'on' : ''}`} onClick={() => muda('dono', '')}>
          <Icone nome="familia" tamanho={18} fundo={!c.dono ? '#fff' : 'var(--claro)'} />Da família
        </button>
        {membros.map((m) => {
          const p = pessoa(m.user_id);
          return (
            <button key={m.user_id} type="button" className={`chip ${c.dono === m.user_id ? 'on' : ''}`} onClick={() => muda('dono', m.user_id)}>
              <Avatar nome={p.nome} cor={p.cor} tamanho={18} />{p.nome}
            </button>
          );
        })}
      </div>
      <p className="ajuda">{c.dono ? `Conta pessoal de ${pessoa(c.dono).nome}. Todos continuam vendo.` : 'Conta da casa, de todos (aluguel, luz, água…).'}</p>

      <label className="campo" htmlFor="obs">Observação <span className="opc">(opcional)</span></label>
      <textarea id="obs" className="input" rows={2} maxLength={90} value={c.obs} onChange={(e) => muda('obs', e.target.value)} placeholder="Parcela da geladeira, loja do centro" />
      <div className="ajuda" style={{ textAlign: 'right' }}>{c.obs.length}/90</div>

      {erro && <p className="erro">{erro}</p>}
      <button className="btn primario largo" style={{ marginTop: 12 }} onClick={salvar} disabled={salvando}>
        {salvando ? 'Salvando…' : 'Salvar conta'}
      </button>
      {editando && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 12 }}>
          <BotaoConfirmar aoConfirmar={excluir} confirmar="Toque de novo para excluir">Excluir conta</BotaoConfirmar>
        </div>
      )}
    </>
  );
}
