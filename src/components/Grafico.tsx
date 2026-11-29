import { useEffect, useMemo, useState } from 'react';
import Icone from './Icone';
import { Segmentado } from './ui';
import type { ContaMes, Fatura, Gasto } from '../lib/types';
import { iconeCategoria } from '../lib/types';
import { competenciaDe, DIAS_SEMANA, diaMes, fimDoMes, formatarBRL, hojeISO, mesCurto, somarDias, somarMeses } from '../lib/format';
import { statusEfetivo } from '../lib/regras';

type Periodo = 'mes' | 'semana' | 'dia';
type Filtro = 'todas' | 'pagas' | 'apagar';
interface Ponto { rotulo: string; nome: string; contas: number; gastos: number; lista: Gasto[] }

export default function Grafico({ comp, contasMes, gastos, faturas }: {
  comp: string; contasMes: ContaMes[]; gastos: Gasto[]; faturas: Fatura[];
}) {
  const [per, setPer] = useState<Periodo>('semana');
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [verC, setVerC] = useState(true);
  const [verG, setVerG] = useState(true);
  const [sel, setSel] = useState(-1);
  const [crescer, setCrescer] = useState(0);
  const hoje = hojeISO();
  const atual = comp === competenciaDe(hoje);

  const pontos = useMemo<Ponto[]>(() => {
    const passa = (c: ContaMes) => {
      if (filtro === 'todas') return true;
      const s = statusEfetivo(c, faturas);
      return filtro === 'pagas' ? s === 'paga' : s !== 'paga';
    };
    const usaGastos = filtro !== 'apagar';
    const somaC = (de: string, ate: string) => contasMes.filter((c) => c.vencimento >= de && c.vencimento <= ate && passa(c)).reduce((s, c) => s + Number(c.valor), 0);
    const gs = (de: string, ate: string) => (usaGastos ? gastos.filter((g) => g.data >= de && g.data <= ate) : []);
    const ponto = (rotulo: string, nome: string, de: string, ate: string): Ponto => {
      const l = gs(de, ate);
      return { rotulo, nome, contas: somaC(de, ate), gastos: l.reduce((s, g) => s + Number(g.valor), 0), lista: l };
    };
    if (per === 'mes') {
      return [-5, -4, -3, -2, -1, 0].map((k) => {
        const c = somarMeses(comp, k);
        const r = mesCurto(c, false);
        return ponto(r.charAt(0).toUpperCase() + r.slice(1), mesCurto(c), c, fimDoMes(c));
      });
    }
    if (per === 'semana') {
      const fim = Number(fimDoMes(comp).slice(8, 10));
      const faixas = [[1, 7], [8, 14], [15, 21], [22, 28]].concat(fim > 28 ? [[29, fim]] : []);
      return faixas.map(([a, b], k) => ponto(`S${k + 1}`, `semana ${a}–${b}/${comp.slice(5, 7)}`,
        `${comp.slice(0, 8)}${String(a).padStart(2, '0')}`, `${comp.slice(0, 8)}${String(b).padStart(2, '0')}`));
    }
    const ultimo = atual ? hoje : fimDoMes(comp);
    return [-6, -5, -4, -3, -2, -1, 0].map((k) => {
      const d = somarDias(ultimo, k);
      const [a, m, dd] = d.split('-').map(Number);
      const dn = DIAS_SEMANA[new Date(a, m - 1, dd).getDay()];
      return ponto(dn, `${dn} ${diaMes(d)}`, d, d);
    });
  }, [per, filtro, comp, contasMes, gastos, faturas, atual, hoje]);

  // seleção padrão: hoje / período atual
  useEffect(() => {
    if (per === 'semana' && atual) setSel(Math.min(Math.floor((Number(hoje.slice(8, 10)) - 1) / 7), pontos.length - 1));
    else setSel(pontos.length - 1);
    setCrescer((c) => c + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [per, comp]);
  useEffect(() => { setCrescer((c) => c + 1); }, [filtro, verC, verG]);

  const [altura, setAltura] = useState(false);
  useEffect(() => {
    setAltura(false);
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setAltura(true)));
    return () => cancelAnimationFrame(r);
  }, [crescer]);

  const usaG = verG && filtro !== 'apagar';
  const val = (p: Ponto) => (verC ? p.contas : 0) + (usaG ? p.gastos : 0);
  const max = Math.max(...pontos.map(val), 1);
  const media = pontos.reduce((s, p) => s + val(p), 0) / pontos.length;
  const s = Math.min(Math.max(sel, 0), pontos.length - 1);
  const p = pontos[s];
  const ant = pontos[s - 1];
  const delta = ant && val(ant) > 0 && val(p) > 0 ? Math.round(((val(p) - val(ant)) / val(ant)) * 100) : null;
  const corContas = filtro === 'apagar' ? '#E3A08A' : 'var(--escuro)';
  const rotC = filtro === 'pagas' ? 'Contas pagas' : filtro === 'apagar' ? 'Contas a pagar' : 'Contas';

  const cats = useMemo(() => {
    const m = new Map<string, number>();
    for (const g of p?.lista ?? []) m.set(g.categoria, (m.get(g.categoria) ?? 0) + Number(g.valor));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [p]);

  return (
    <section className="cartao-claro grafico" aria-label="Para onde foi o dinheiro">
      <div style={{ fontSize: 21, marginBottom: 8 }}>Para onde foi o dinheiro</div>
      <Segmentado opcoes={[['mes', 'Mês'], ['semana', 'Semana'], ['dia', 'Dia']]} valor={per} aoMudar={setPer} rotulo="Período" />
      <div style={{ marginTop: 8 }}>
        <Segmentado claro opcoes={[['todas', 'Todas'], ['pagas', 'Pagas'], ['apagar', 'A pagar']]} valor={filtro} aoMudar={setFiltro} rotulo="Situação das contas" />
      </div>
      <div className="legenda">
        <button type="button" className={verC ? 'on' : ''} onClick={() => { if (verC && !usaG) return; setVerC(!verC); }}>
          <span className="quadradinho" style={{ background: corContas }} />Contas
        </button>
        <button type="button" className={usaG ? 'on' : ''} disabled={filtro === 'apagar'}
          title={filtro === 'apagar' ? 'Gastos do dia a dia já foram pagos' : undefined}
          onClick={() => { if (usaG && !verC) return; setVerG(!verG); }}>
          <span className="quadradinho" style={{ background: 'var(--destaque)' }} />Gastos do dia a dia
        </button>
      </div>
      <div className="area-barras">
        <div className="media" style={{ bottom: 22 + (media / max) * 112, opacity: media ? 1 : 0 }}><span>média</span></div>
        <div className="barras">
          {pontos.map((pt, k) => (
            <button type="button" key={pt.nome} className={`col ${k === s ? 'sel' : ''}`} onClick={() => setSel(k)} aria-label={`${pt.nome}: ${formatarBRL(val(pt))}`}>
              <span className="num">{Math.round(val(pt)).toLocaleString('pt-BR')}</span>
              <span className="barra" style={{ height: altura ? (val(pt) / max) * 112 : 0 }}>
                <div style={{ flex: verC ? pt.contas : 0, background: corContas }} />
                <div style={{ flex: usaG ? pt.gastos : 0, background: 'var(--destaque)' }} />
              </span>
              <span className="rot">{pt.rotulo}</span>
            </button>
          ))}
        </div>
      </div>
      {p && (
        <div key={`${per}${s}${filtro}`} className="detalhe-graf fade">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <div>
              <div className="pequeno-t suave">{p.nome}{filtro !== 'todas' ? ` · ${rotC.toLowerCase()}` : ''}</div>
              <div style={{ fontSize: 23, lineHeight: 1.1 }}>{formatarBRL(val(p))}</div>
            </div>
            {delta !== null && <span className={`delta ${delta > 0 ? 'sobe' : 'desce'}`}>{delta > 0 ? '▲' : '▼'} {Math.abs(delta)}% vs anterior</span>}
          </div>
          <div className="pequeno-t" style={{ display: 'flex', gap: 12, margin: '6px 0 2px', flexWrap: 'wrap' }}>
            {verC && <span><span className="quadradinho" style={{ background: corContas }} /> {rotC} {formatarBRL(p.contas)}</span>}
            {usaG && <span><span className="quadradinho" style={{ background: 'var(--destaque)' }} /> Gastos {formatarBRL(p.gastos)}</span>}
          </div>
          {usaG && cats.slice(0, 3).map(([cat, v]) => (
            <div key={cat} className="cat-linha">
              <Icone nome={iconeCategoria(cat)} tamanho={24} fundo="var(--fundo)" />
              <span style={{ flex: 1 }}>{cat}</span>
              <div className="mini-barra"><div style={{ width: `${Math.round((v / cats[0][1]) * 100)}%` }} /></div>
              <span style={{ minWidth: 76, textAlign: 'right' }}>{formatarBRL(v)}</span>
            </div>
          ))}
          {filtro === 'apagar' && (
            <p className="pequeno-t suave" style={{ marginTop: 4 }}>
              {val(p) ? 'Inclui as contas atrasadas. Gastos do dia a dia já saíram, por isso não entram aqui.' : 'Nada a pagar neste período.'}
            </p>
          )}
          {usaG && !cats.length && <p className="pequeno-t suave" style={{ marginTop: 4 }}>Sem gastos do dia a dia neste período.</p>}
        </div>
      )}
    </section>
  );
}
