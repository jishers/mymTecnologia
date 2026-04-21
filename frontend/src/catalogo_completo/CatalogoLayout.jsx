import React, { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useCatalogoCart } from './CatalogoCartContext.jsx';
import { CATALOGO_COMPLETO_PATH } from './routes.js';

export function CatalogoLayout() {
  const { totalUnidades } = useCatalogoCart();
  const [menuOpen, setMenuOpen] = useState(false);

  const linkClass = ({ isActive }) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-brand-yellow text-brand-dark'
        : 'text-slate-200 hover:bg-slate-800 hover:text-brand-yellow'
    }`;

  const base = CATALOGO_COMPLETO_PATH;

  return (
    <div className="min-h-screen bg-brand-light text-slate-900 flex flex-col">
      <header className="sticky top-0 z-40 bg-brand-dark text-white shadow-lg">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex h-16 items-center justify-between gap-4">
            <Link to={base} className="flex items-center gap-2 min-w-0 shrink-0">
              <img
                src="/logo-mym-tecnologia.png"
                alt="M&M Tecnología"
                width={36}
                height={36}
                className="h-9 w-9 shrink-0 rounded-md object-contain"
              />
              <div className="leading-tight min-w-0">
                <div className="text-base font-semibold tracking-wide truncate">
                  MYM <span className="text-brand-yellow">Tecnología</span>
                </div>
                <div className="text-[11px] text-slate-400 truncate hidden sm:block">
                  Catálogo completo
                </div>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <NavLink to={base} end className={linkClass}>
                Inicio
              </NavLink>
              <NavLink to={`${base}/carrito`} className={linkClass}>
                Carrito
                {totalUnidades > 0 && (
                  <span className="ml-1.5 inline-flex min-w-[1.25rem] justify-center rounded-full bg-brand-yellow px-1.5 py-0.5 text-[11px] font-bold text-brand-dark">
                    {totalUnidades > 99 ? '99+' : totalUnidades}
                  </span>
                )}
              </NavLink>
              <Link
                to="/"
                className="ml-2 rounded-lg border border-slate-500/50 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-brand-yellow transition-colors"
              >
                Página principal
              </Link>
            </nav>

            <div className="flex md:hidden items-center gap-2">
              <Link
                to={`${base}/carrito`}
                className="relative flex h-10 min-w-[2.5rem] items-center justify-center rounded-lg border border-slate-600 bg-slate-800/50 px-3 text-sm font-semibold text-brand-yellow"
              >
                Carrito
                {totalUnidades > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-brand-yellow px-1 text-[10px] font-bold text-brand-dark">
                    {totalUnidades > 99 ? '99+' : totalUnidades}
                  </span>
                )}
              </Link>
              <button
                type="button"
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-600 bg-slate-800/50 text-white"
                aria-label="Menú"
                onClick={() => setMenuOpen((o) => !o)}
              >
                <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            </div>
          </div>

          {menuOpen && (
            <div className="md:hidden border-t border-slate-700 py-3 flex flex-col gap-1">
              <NavLink
                to={base}
                end
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Inicio
              </NavLink>
              <NavLink
                to={`${base}/carrito`}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:bg-slate-800"
              >
                Carrito ({totalUnidades})
              </NavLink>
              <Link
                to="/"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 text-sm text-slate-400 hover:text-brand-yellow"
              >
                Página principal
              </Link>
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 w-full">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        © {new Date().getFullYear()} MYM Tecnología — Catálogo completo
      </footer>
    </div>
  );
}
