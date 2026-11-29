import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icone from './Icone';
import { Avatar, Pilula, Selo } from './ui';
import { useApp } from '../lib/AppContext';
import { diaMes, formatarBRL } from '../lib/format';
import { detalheParcela, type ItemPainel } from '../lib/regras';
import { iconeCategoria, NOME_FORMA } from '../lib/types';

interface Props {
  itens: ItemPainel[];
  selecionado: string | null;
  aoSelecionar: (id: string) => void;
  aoPagar: (item: ItemPainel) => void;
  aoEditarValor: (item: ItemPainel) => void;
  vazio: React.ReactNode;
}

export default function Carrossel({ itens, selecionado, aoSelecionar, aoPagar, aoEditarValor, vazio }: Props) {
  const { podeEditar, pessoa } = useApp();
  const navigate = useNavigate();
  const i = Math.max(0, itens.findIndex((x) => x.id === selecionado));
  const item = itens[i];
  const [dir, setDir] = useState('');
  const x0 = useRef<number | null>(null);
  const [pop, setPop] = useState(0);

  useEffect(() => { if (!selecionado && itens[0]) aoSelecionar(itens[0].id); }, [selecionado, itens, aoSelecionar]);

  const ir = (d: number) => {
    if (itens.length < 2) return;
    setDir(d > 0 ? 'entra-esq' : 'entra-dir');
    aoSelecionar(itens[(i + d + itens.length) % itens.length].id);
  };

  if (!item) return <div className="carrossel"><div className="cc" style={{ left: 0, right: 0 }}>{vazio}</div></div>;

  const c = item.tipo === 'conta' ? item.conta : null;
  const dono = c?.dono_id ? pessoa(c.dono_id) : null;

  return (
    <>
      <div className="carrossel"
        onPointerDown={(e) => { x0.current = e.clientX; }}
        onPointerUp={(e) => {
          if (x0.current === null) return;
          const dx = e.clientX - x0.current; x0.current = null;
          if (Math.abs(dx) > 30) ir(dx < 0 ? 1 : -1);
        }}>
        <div className="traseiro esq" role="button" aria-label="Conta anterior" onClick={() => ir(-1)} />
        <div className="traseiro dir" role="button" aria-label="Próxima conta" onClick={() => ir(1)} />
        <article key={item.id + pop} className={`cc ${dir} ${pop ? 'pop' : ''}`} aria-live="polite">
          <div className="cc-topo">
            <div className="cc-nome">
              <Icone nome={item.tipo === 'fatura' ? 'cartao' : iconeCategoria(item.categoria)} tamanho={30} fundo="var(--fundo)" />
              <span>{item.nome}<br />vence {diaMes(item.vencimento)}</span>
            </div>
            <div className="cc-valor">
              <div>
                {podeEditar && item.tipo === 'conta' && item.status !== 'paga'
                  ? <button className="cc-valor-btn" onClick={() => aoEditarValor(item)} title="Ajustar o valor deste mês">{formatarBRL(item.valor)}</button>
                  : formatarBRL(item.valor)}
              </div>
              <div style={{ marginTop: 4 }}><Selo situacao={item.situacao} /></div>
            </div>
          </div>
          <div className="cc-corpo">
            {item.tipo === 'conta' && c ? (
              <>
                <div className="chips" style={{ gap: 5 }}>
                  <Pilula icone={c.tipo === 'fixa' ? 'fixa' : c.tipo === 'parcelada' ? 'parcela' : 'contas'}>
                    {c.tipo === 'fixa' ? 'Conta fixa' : c.tipo === 'parcelada' ? detalheParcela(c) : 'Avulsa'}
                  </Pilula>
                  <Pilula icone={c.forma_pagamento}>{NOME_FORMA[c.forma_pagamento]}</Pilula>
                  {dono
                    ? <span className="pilula" style={{ background: '#fff' }}><Avatar nome={dono.nome} cor={dono.cor} tamanho={16} />De {dono.nome}</span>
                    : <Pilula icone="familia" className="branco">Da família</Pilula>}
                </div>
                {c.observacao
                  ? <div className="cc-obs">“{c.observacao}”</div>
                  : <div className="cc-obs suave" style={{ fontStyle: 'normal', fontSize: 14 }}>Sem observação.</div>}
              </>
            ) : item.tipo === 'fatura' ? (
              <>
                <div className="chips" style={{ gap: 5 }}>
                  <Pilula icone="cartao">{item.cartao.banco} · {item.itens.length} {item.itens.length === 1 ? 'item' : 'itens'}</Pilula>
                </div>
                <div className="cc-itens">
                  {item.itens.slice(0, 4).map((x, k) => (
                    <div key={k}><span>{x.nome} <small>{x.detalhe}</small></span><span>{formatarBRL(x.valor)}</span></div>
                  ))}
                  {item.itens.length > 4 && <small>+ {item.itens.length - 4} itens</small>}
                </div>
                <button className="cc-link" onClick={() => navigate(`/cartoes?c=${item.cartao.id}&m=${item.competencia}`)}>
                  Ver no cartão de {item.cartao.dono} ›
                </button>
              </>
            ) : null}
            {podeEditar && (
              <button className={`btn cc-btn ${item.status === 'paga' ? 'contorno' : 'primario'}`}
                onClick={() => { setPop((p) => p + 1); aoPagar(item); }}>
                {item.status === 'paga' ? 'Desfazer pagamento' : item.tipo === 'fatura' ? 'Pagar fatura' : 'Marcar como paga'}
              </button>
            )}
          </div>
        </article>
      </div>
      <div className="pontos" aria-hidden>
        {itens.map((x, k) => (
          <span key={x.id} style={{ width: k === i ? 18 : 7, background: k === i ? 'var(--escuro)' : 'var(--traseiro)', opacity: k === i ? 1 : 0.45 }} />
        ))}
      </div>
    </>
  );
}
