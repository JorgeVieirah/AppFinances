import { NavLink, Outlet, useLocation } from 'react-router-dom';
import Icone from './Icone';
import { modoDemo } from '../lib/api';

const LINKS = [
  { to: '/', rotulo: 'Painel', icone: 'painel', end: true },
  { to: '/contas', rotulo: 'Contas', icone: 'contas', end: false },
  { to: '/cartoes', rotulo: 'Cartões', icone: 'cartao', end: false },
  { to: '/gastos', rotulo: 'Gastos', icone: 'gastos', end: false },
  { to: '/familia', rotulo: 'Família', icone: 'familia', end: false },
];

export default function Layout() {
  const { pathname } = useLocation();
  return (
    <div className="app">
      {modoDemo && <div className="faixa-demo">Modo demonstração · dados de exemplo</div>}
      <main key={pathname} className="tela fade">
        <Outlet />
      </main>
      <nav className="menu" aria-label="Navegação principal">
        {LINKS.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end}>
            {({ isActive }) => (
              <>
                <Icone nome={l.icone} tamanho={28} fundo={isActive ? 'var(--claro)' : 'transparent'}
                  traco={isActive ? 'var(--texto)' : '#fff'} />
                <span>{l.rotulo}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
