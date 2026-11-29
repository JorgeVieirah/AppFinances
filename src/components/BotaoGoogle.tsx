import { useEffect, useRef, useState } from 'react';
import { api, googleClientId, mensagemErro, modoDemo } from '../lib/api';

/**
 * Botão "Continuar com Google".
 * Usa o botão oficial do Google Identity Services (desenhado pelo próprio Google,
 * dentro das regras de marca) e entra no Supabase com signInWithIdToken.
 */

interface GoogleId {
  initialize(o: Record<string, unknown>): void;
  renderButton(el: HTMLElement, o: Record<string, unknown>): void;
}
declare global {
  interface Window { google?: { accounts: { id: GoogleId } } }
}

let carregando: Promise<void> | null = null;
function carregarScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  carregando ??= new Promise((ok, erro) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => { carregando = null; erro(new Error('Não foi possível carregar o login do Google.')); };
    document.head.appendChild(s);
  });
  return carregando;
}

async function gerarNonce() {
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
  const hashedNonce = Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
  return { nonce, hashedNonce };
}

export default function BotaoGoogle({ aoErro }: { aoErro: (msg: string) => void }) {
  const lugar = useRef<HTMLDivElement>(null);
  const [entrando, setEntrando] = useState(false);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    if (modoDemo || !googleClientId) return;
    let ativo = true;
    (async () => {
      try {
        await carregarScript();
        const { nonce, hashedNonce } = await gerarNonce();
        if (!ativo || !lugar.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: googleClientId,
          nonce: hashedNonce,
          use_fedcm_for_prompt: true,
          callback: async (r: { credential: string }) => {
            setEntrando(true);
            try { await api.entrarComGoogle(r.credential, nonce); }
            catch (e) { aoErro(mensagemErro(e)); setEntrando(false); }
          },
        });
        const largura = Math.min(400, Math.round(lugar.current.getBoundingClientRect().width) || 320);
        window.google.accounts.id.renderButton(lugar.current, {
          type: 'standard', theme: 'outline', size: 'large', shape: 'pill',
          text: 'continue_with', logo_alignment: 'center', width: largura, locale: 'pt-BR',
        });
      } catch (e) {
        if (ativo) { setFalhou(true); aoErro(mensagemErro(e)); }
      }
    })();
    return () => { ativo = false; };
  }, [aoErro]);

  // No modo demo não há Google: um botão neutro só para ver o fluxo
  if (modoDemo) {
    return (
      <button type="button" className="btn largo botao-google-demo" onClick={() => api.entrarComGoogle('', '')}>
        Continuar com Google (demonstração)
      </button>
    );
  }
  if (!googleClientId || falhou) return null;

  return (
    <div className="botao-google">
      <div ref={lugar} style={{ display: entrando ? 'none' : 'flex', justifyContent: 'center', minHeight: 44 }} />
      {entrando && <div className="pequeno-t" style={{ textAlign: 'center', padding: 12 }}>Entrando com Google…</div>}
    </div>
  );
}
