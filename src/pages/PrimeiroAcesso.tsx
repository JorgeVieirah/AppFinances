import { useState, type FormEvent } from 'react';
import { api, mensagemErro } from '../lib/api';
import { useApp } from '../lib/AppContext';
import { CORES_PESSOA } from '../lib/types';

/**
 * "Como a família vai te chamar?" — aparece uma vez, no primeiro acesso.
 * Também é usada para editar o nome e a cor depois (Família → Conta → Editar).
 */
export function FormPerfil({ aoConcluir, editar }: { aoConcluir: () => void; editar?: boolean }) {
  const { perfil, sessao, familias, recarregarFamilias, recarregarMembros, toast } = useApp();
  const [nome, setNome] = useState(perfil?.nome ?? '');
  const [cor, setCor] = useState(perfil?.cor ?? CORES_PESSOA[0]);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const inicial = (nome.trim()[0] ?? '?').toUpperCase();

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) { setErro('Diga como quer ser chamado'); return; }
    setSalvando(true); setErro('');
    try {
      await api.salvarPerfil(sessao!.userId, { nome: nome.trim(), cor });
      await Promise.all([recarregarFamilias(), recarregarMembros()]);
      if (editar) toast('Perfil atualizado');
      aoConcluir();
    } catch (err) { setErro(mensagemErro(err)); } finally { setSalvando(false); }
  }

  return (
    <form className="entrada fade" onSubmit={salvar} noValidate>
      {!editar && familias.length === 0 && <div className="pequeno-t" style={{ textAlign: 'center', color: 'var(--traseiro)', fontWeight: 600 }}>Primeiro acesso · passo 1 de 2</div>}
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 16 }}>
        <div key={cor} className="avatar pop" style={{ width: 88, height: 88, fontSize: 38, background: cor, transition: 'background .3s' }}>{inicial}</div>
      </div>
      <h1 style={{ fontSize: 30 }}>{editar ? 'Seu perfil' : <>Como a família<br />vai te chamar?</>}</h1>
      <p className="sub" style={{ fontFamily: 'var(--sans)', fontSize: 13.5 }}>Pode ser seu nome ou um apelido. Dá para mudar depois.</p>

      <label className="campo" htmlFor="apelido">Nome ou apelido</label>
      <input id="apelido" className={`input ${erro ? 'ruim' : ''}`} value={nome} maxLength={30} autoComplete="nickname"
        onChange={(e) => { setNome(e.target.value); setErro(''); }} />
      {erro && <div className="erro-campo">{erro}</div>}
      {!editar && sessao?.email && <p className="ajuda">Entrou como <b>{sessao.email}</b></p>}

      <label className="campo">Cor da sua bolinha</label>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }} role="radiogroup" aria-label="Cor da sua bolinha">
        {CORES_PESSOA.map((c) => (
          <button key={c} type="button" role="radio" aria-checked={c === cor} aria-label={`Cor ${c}`} onClick={() => setCor(c)}
            style={{ width: 36, height: 36, borderRadius: '50%', border: 'none', cursor: 'pointer', background: c,
              boxShadow: c === cor ? `0 0 0 3px var(--fundo), 0 0 0 5px ${c}` : 'none', transition: 'box-shadow .2s' }} />
        ))}
      </div>
      <div className="cartao-branco pequeno-t" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12, padding: '8px 10px' }}>
        <span className="suave">Assim você aparece:</span>
        <span className="avatar" style={{ width: 24, height: 24, fontSize: 11, background: cor }}>{inicial}</span>
        <span>Pago por <b>{nome.trim() || '…'}</b></span>
      </div>

      <button className="btn primario largo" style={{ marginTop: 20 }} disabled={salvando}>{salvando ? 'Salvando…' : editar ? 'Salvar' : 'Continuar'}</button>
      {editar && <button type="button" className="link-btn" style={{ alignSelf: 'center', marginTop: 10 }} onClick={aoConcluir}>Cancelar</button>}
    </form>
  );
}

export default function PrimeiroAcesso() {
  return (
    <main className="centro">
      <FormPerfil aoConcluir={() => {}} />
    </main>
  );
}
