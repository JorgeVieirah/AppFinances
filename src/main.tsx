import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { AppProvider } from './lib/AppContext';
import App from './App';
import './styles.css';

// O demo publicado como página única guarda a rota em memória (sem mexer na URL)
const Router = import.meta.env.VITE_ROTAS_MEMORIA === '1' ? MemoryRouter : BrowserRouter;

if (import.meta.env.VITE_PWA !== '0') {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true })).catch(() => {});
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <AppProvider>
        <App />
      </AppProvider>
    </Router>
  </StrictMode>,
);
