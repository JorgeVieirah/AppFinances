import { useEffect, useRef, useState, type ReactNode } from 'react';
import Icone from './Icone';
import type { Cartao, Situacao } from '../lib/types';
import { formatarBRL } from '../lib/format';

/** Controle segmentado com "pílula" deslizante */
export function Segmentado<T extends string>({ opcoes, valor, aoMudar, claro, rotulo }: {
  opcoes: [T, string][]; valor: T; aoMudar: (v: T) => void; claro?: boolean; rotulo?: string;
}) {
  const i = Math.max(0, opcoes.findIndex((o) => o[0] === valor));
  return (
    <div className={`seg ${claro ? 'claro' : ''}`} role="radiogroup" aria-label={rotulo}
      style={{ gridTemplateColumns: `repeat(${opcoes.length}, 1fr)` }}>
      <div className="seg-knob" style={{ width: `calc((100% - 6px) / ${opcoes.length})`, transform: `translateX(${i * 100}%)` }} />
      {opcoes.map(([v, l], k) => (
        <button key={v} type="button" role="radio" aria-checked={k === i} className={k === i ? 'on' : ''} onClick={() => aoMudar(v)}>{l}</button>
      ))}
    </div>
  );
}

export function Avatar({ nome, cor, tamanho = 26, borda }: { nome: string; cor: string; tamanho?: number; borda?: string }) {
  return (
    <span className="avatar" title={nome}
      style={{ width: tamanho, height: tamanho, background: cor, fontSize: tamanho * 0.42, border: borda ? `2px solid ${borda}` : undefined }}>
      {nome[0]?.toUpperCase()}
    </span>
  );
}

export function Pilula({ icone, children, className }: { icone?: string; children: ReactNode; className?: string }) {
  return <span className={`pilula ${className ?? ''}`}>{icone && <Icone nome={icone} tamanho={15} />}{children}</span>;
}

const NOME_SITUACAO: Record<Situacao, string> = { paga: 'Paga', pendente: 'A pagar', atrasada: 'Atrasada' };
export function Selo({ situacao }: { situacao: Situacao }) {
  return <span className={`selo ${situacao}`}>{NOME_SITUACAO[situacao]}</span>;
}

/** Número em reais que "sobe" até o valor */
export function Valor({ v, animar = true }: { v: number; animar?: boolean }) {
  const [mostrado, setMostrado] = useState(animar ? 0 : v);
  const de = useRef(animar ? 0 : v);
  useEffect(() => {
    const reduzir = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!animar || reduzir) { setMostrado(v); de.current = v; return; }
    const inicio = performance.now(), a = de.current;
    let raf = 0;
    const passo = (t: number) => {
      const k = Math.min(1, (t - inicio) / 600);
      setMostrado(a + (v - a) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(passo); else de.current = v;
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, [v, animar]);
  return <>{formatarBRL(mostrado)}</>;
}

export function CartaoVisual({ c, pequeno }: { c: Pick<Cartao, 'banco' | 'dono' | 'final' | 'dia_fechamento' | 'dia_vencimento' | 'cor'>; pequeno?: boolean }) {
  return (
    <div className={`cartao-visual ${pequeno ? 'pequeno' : ''}`} style={{ background: c.cor }}>
      <span className="bolha b1" /><span className="bolha b2" />
      <div className="cv-topo"><span className="cv-banco">{c.banco || <span className="apagado">Banco</span>}</span>
        <Icone nome="familia" tamanho={26} fundo="rgba(255,255,255,.18)" traco="#fff" /></div>
      <div className="cv-chip" />
      <div className="cv-numero">•••• •••• •••• {(c.final + '••••').slice(0, 4)}</div>
      <div className="cv-rodape"><span>De <b>{c.dono || '—'}</b></span>
        <span>fecha dia {c.dia_fechamento || '?'} · vence dia {c.dia_vencimento || '?'}</span></div>
    </div>
  );
}

export function NavegaMes({ comp, rotulo, aoMudar, pequeno }: { comp: string; rotulo: string; aoMudar: (d: number) => void; pequeno?: boolean }) {
  return (
    <div className={`navega-mes ${pequeno ? 'pequeno' : ''}`}>
      <button type="button" aria-label="Mês anterior" onClick={() => aoMudar(-1)}>‹</button>
      <span key={comp} className="fade">{rotulo}</span>
      <button type="button" aria-label="Próximo mês" onClick={() => aoMudar(1)}>›</button>
    </div>
  );
}

export function Carregando() {
  return <div className="carregando"><span /><span /><span /></div>;
}

/** Botão de exclusão que pede um segundo toque */
export function BotaoConfirmar({ children, confirmar = 'Toque de novo para confirmar', aoConfirmar, className }: {
  children: ReactNode; confirmar?: string; aoConfirmar: () => void; className?: string;
}) {
  const [armado, setArmado] = useState(false);
  useEffect(() => {
    if (!armado) return;
    const t = setTimeout(() => setArmado(false), 3500);
    return () => clearTimeout(t);
  }, [armado]);
  return (
    <button type="button" className={`btn pequeno perigo ${armado ? 'armado' : ''} ${className ?? ''}`}
      onClick={(e) => { e.stopPropagation(); if (armado) { setArmado(false); aoConfirmar(); } else setArmado(true); }}>
      {armado ? confirmar : children}
    </button>
  );
}
