import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './lib/AppContext';
import { modoDemo, supabaseConfigurado } from './lib/api';
import Layout from './components/Layout';
import { Carregando } from './components/ui';
import { Login, NovaSenha, Onboarding } from './pages/Entrada';
import Painel from './pages/Painel';
import Cartoes from './pages/Cartoes';
import FormCartao from './pages/FormCartao';
import Contas from './pages/Contas';
import FormConta from './pages/FormConta';
import Gastos from './pages/Gastos';
import Familia from './pages/Familia';

export default function App() {
  const { carregando, sessao, familia, recuperandoSenha, concluirRecuperacao, erroCarga, recarregarFamilias, sair } = useApp();

  if (!modoDemo && !supabaseConfigurado) {
    return (
      <main className="centro">
        <div className="entrada cartao-branco">
          <h1 style={{ fontSize: 26 }}>Configuração pendente</h1>
          <p className="pequeno-t" style={{ marginTop: 8, lineHeight: 1.5 }}>
            Crie o arquivo <code>.env.local</code> com <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code> (veja o README),
            ou rode <code>npm run demo</code> para testar com dados de exemplo.
          </p>
        </div>
      </main>
    );
  }

  if (recuperandoSenha) return <NovaSenha aoConcluir={concluirRecuperacao} />;
  if (carregando) return <main className="centro"><Carregando /></main>;
  if (!sessao) return <Login />;
  if (erroCarga) {
    return (
      <main className="centro">
        <div className="entrada cartao-branco fade">
          <h1 style={{ fontSize: 26 }}>Não foi possível carregar</h1>
          <p className="erro">{erroCarga}</p>
          <button className="btn primario largo" style={{ marginTop: 14 }} onClick={() => recarregarFamilias()}>Tentar de novo</button>
          <button className="link-btn" style={{ marginTop: 10, alignSelf: 'center' }} onClick={sair}>Sair</button>
        </div>
      </main>
    );
  }
  if (!familia) return <Onboarding />;

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Painel />} />
        <Route path="contas" element={<Contas />} />
        <Route path="contas/nova" element={<FormConta />} />
        <Route path="contas/:id" element={<FormConta />} />
        <Route path="cartoes" element={<Cartoes />} />
        <Route path="cartoes/novo" element={<FormCartao />} />
        <Route path="cartoes/:id" element={<FormCartao />} />
        <Route path="gastos" element={<Gastos />} />
        <Route path="familia" element={<Familia />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
