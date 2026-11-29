import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, mensagemErro } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { CORES_CARTAO } from '../lib/types';
import { BotaoConfirmar, CartaoVisual } from '../components/ui';

type Campos = { dono: string; banco: string; final: string; dia_fechamento: string; dia_vencimento: string; cor: string };
const VAZIO: Campos = { dono: '', banco: '', final: '', dia_fechamento: '', dia_vencimento: '', cor: CORES_CARTAO[0] };

export default function FormCartao() {
  const { id } = useParams();
  const { familia, membros, mudou, toast } = useApp();
  const navigate = useNavigate();
  const [c, setC] = useState<Campos>(VAZIO);
  const [ativo, setAtivo] = useState(true);
  const [erros, setErros] = useState<Partial<Record<keyof Campos, string>>>({});
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [pop, setPop] = useState(0);

  useEffect(() => {
    if (!id) return;
    api.cartoes(familia!.id).then((ks) => {
      const k = ks.find((x) => x.id === id);
      if (k) {
        setC({ dono: k.dono, banco: k.banco, final: k.final, dia_fechamento: String(k.dia_fechamento), dia_vencimento: String(k.dia_vencimento), cor: k.cor });
        setAtivo(k.ativo);
      }
    });
  }, [id, familia]);

  const muda = (k: keyof Campos, v: string) => {
    if (k === 'final' || k === 'dia_fechamento' || k === 'dia_vencimento') v = v.replace(/\D/g, '');
    setC((x) => ({ ...x, [k]: v }));
    setErros((e) => ({ ...e, [k]: undefined }));
  };

  const f = Number(c.dia_fechamento), v = Number(c.dia_vencimento);

  async function salvar() {
    const e: typeof erros = {};
    if (!c.dono.trim()) e.dono = 'Diga de quem é o cartão';
    if (!c.banco.trim()) e.banco = 'Informe o banco';
    if (!/^\d{4}$/.test(c.final)) e.final = 'Digite exatamente 4 números';
    if (!(f >= 1 && f <= 31)) e.dia_fechamento = 'Dia entre 1 e 31';
    if (!(v >= 1 && v <= 31)) e.dia_vencimento = 'Dia entre 1 e 31';
    setErros(e);
    if (Object.keys(e).length) return;
    setSalvando(true); setErro('');
    try {
      await api.salvarCartao({
        familia_id: familia!.id, dono: c.dono.trim(), banco: c.banco.trim(), final: c.final,
        dia_fechamento: f, dia_vencimento: v, cor: c.cor, ativo,
      }, id);
      setPop((p) => p + 1);
      toast(`Cartão de ${c.dono.trim()} salvo`);
      mudou();
      setTimeout(() => navigate('/cartoes'), 350);
    } catch (err) { setErro(mensagemErro(err)); } finally { setSalvando(false); }
  }

  async function excluir() {
    try { await api.excluirCartao(id!); toast('Cartão excluído'); mudou(); navigate('/cartoes'); }
    catch (err) { setErro(mensagemErro(err)); }
  }

  async function arquivar() {
    try {
      await api.salvarCartao({ familia_id: familia!.id, dono: c.dono, banco: c.banco, final: c.final, dia_fechamento: f, dia_vencimento: v, cor: c.cor, ativo: !ativo }, id);
      toast(ativo ? 'Cartão arquivado' : 'Cartão reativado'); mudou(); navigate('/cartoes');
    } catch (err) { setErro(mensagemErro(err)); }
  }

  const campo = (k: keyof Campos, rot: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <>
      <label className="campo" htmlFor={k}>{rot}</label>
      <input id={k} className={`input ${erros[k] ? 'ruim' : ''}`} value={c[k]} onChange={(e) => muda(k, e.target.value)} {...props} />
      {erros[k] && <div className="erro-campo">{erros[k]}</div>}
    </>
  );

  return (
    <>
      <div className="titulo-pagina">
        <Link to="/cartoes" className="voltar">‹ Voltar</Link>
        <h1 style={{ fontSize: 26 }}>{id ? 'Editar cartão' : 'Novo cartão'}</h1>
        <span style={{ width: 50 }} />
      </div>
      <div key={pop} className={pop ? 'pop' : ''} style={{ marginTop: 12 }}>
        <CartaoVisual c={{ ...c, dia_fechamento: f, dia_vencimento: v }} />
      </div>

      {campo('dono', 'De quem é', { placeholder: 'Nome de quem é o cartão', maxLength: 40 })}
      <div className="chips" style={{ marginTop: 6, alignItems: 'center' }}>
        {membros.map((m) => (
          <button key={m.user_id} type="button" className="chip" style={{ padding: '3px 10px' }} onClick={() => muda('dono', m.nome)}>{m.nome}</button>
        ))}
        <span className="ajuda" style={{ marginTop: 0 }}>ou digite qualquer nome</span>
      </div>
      {campo('banco', 'Banco', { placeholder: 'Nome do banco', maxLength: 40 })}
      {campo('final', '4 últimos dígitos', { inputMode: 'numeric', maxLength: 4, placeholder: '1234', style: { width: 120, letterSpacing: 3 } })}
      <p className="ajuda">Só os 4 últimos, para identificar. O número completo nunca é salvo.</p>
      <div className="grade-2">
        <div>{campo('dia_fechamento', 'Fecha no dia', { inputMode: 'numeric', maxLength: 2, placeholder: '22' })}</div>
        <div>{campo('dia_vencimento', 'Vence no dia', { inputMode: 'numeric', maxLength: 2, placeholder: '30' })}</div>
      </div>
      <div className="info">
        {f >= 1 && f <= 31 && v >= 1 && v <= 31
          ? <>Compras feitas até o dia <b>{f}</b> entram na fatura que vence no dia <b>{v}</b>{v > f ? ' do mesmo mês' : ' do mês seguinte'}. Depois do dia {f}, vão para a próxima.</>
          : 'Preencha fechamento e vencimento para ver como as compras caem nas faturas.'}
      </div>
      <label className="campo">Cor do cartão</label>
      <div style={{ display: 'flex', gap: 12 }} role="radiogroup" aria-label="Cor do cartão">
        {CORES_CARTAO.map((cor) => (
          <button key={cor} type="button" role="radio" aria-checked={cor === c.cor} aria-label={`Cor ${cor}`} onClick={() => muda('cor', cor)}
            style={{ width: 36, height: 36, borderRadius: '50%', border: 'none', cursor: 'pointer', background: cor,
              boxShadow: cor === c.cor ? `0 0 0 3px var(--fundo), 0 0 0 5px ${cor}` : 'none', transition: 'box-shadow .2s' }} />
        ))}
      </div>
      {erro && <p className="erro">{erro}</p>}
      <button className="btn primario largo" style={{ marginTop: 18 }} onClick={salvar} disabled={salvando}>
        {salvando ? 'Salvando…' : 'Salvar cartão'}
      </button>
      {id && (
        <div className="acoes" style={{ marginTop: 12, justifyContent: 'center' }}>
          <button className="btn pequeno" onClick={arquivar}>{ativo ? 'Arquivar cartão' : 'Reativar cartão'}</button>
          <BotaoConfirmar aoConfirmar={excluir}>Excluir</BotaoConfirmar>
        </div>
      )}
    </>
  );
}
