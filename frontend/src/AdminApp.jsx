import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import { NAV_MODULOS_MENU } from './constants/modulosNav.js';
import { STORAGE_CARRITO_PARA_VENTA } from './constants/ventaDesdeCatalogo.js';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import { BloqueoPantallaFlotante } from './components/BloqueoPantallaFlotante.jsx';
import { MymBrandLogo } from './components/MymBrandLogo.jsx';

/* Carga diferida: evita pedir módulos de otras rutas al abrir el Dashboard y reduce errores raros de HMR */
const ProductosPage = lazy(() =>
  import('./pages/ProductosPage.jsx').then((m) => ({ default: m.ProductosPage }))
);
const CategoriasPage = lazy(() =>
  import('./pages/CategoriasPage.jsx').then((m) => ({ default: m.CategoriasPage }))
);
const MarcasPage = lazy(() =>
  import('./pages/MarcasPage.jsx').then((m) => ({ default: m.MarcasPage }))
);
const ProveedoresPage = lazy(() =>
  import('./pages/ProveedoresPage.jsx').then((m) => ({ default: m.ProveedoresPage }))
);
const ComprasPage = lazy(() =>
  import('./pages/ComprasPage.jsx').then((m) => ({ default: m.ComprasPage }))
);
const VentasPage = lazy(() =>
  import('./pages/VentasPage.jsx').then((m) => ({ default: m.VentasPage }))
);
const FacturasPage = lazy(() =>
  import('./pages/FacturasPage.jsx').then((m) => ({ default: m.FacturasPage }))
);
const UsuariosPage = lazy(() =>
  import('./pages/UsuariosPage.jsx').then((m) => ({ default: m.UsuariosPage }))
);
const ReportesPage = lazy(() =>
  import('./pages/ReportesPage.jsx').then((m) => ({ default: m.ReportesPage }))
);
const HistorialPage = lazy(() =>
  import('./pages/HistorialPage.jsx').then((m) => ({ default: m.HistorialPage }))
);
const GarantiasPage = lazy(() =>
  import('./pages/GarantiasPage.jsx').then((m) => ({ default: m.GarantiasPage }))
);

const navItems = NAV_MODULOS_MENU;

const SIN_MODULOS = '__sin_modulos__';

function itemsMenuVisibles(u) {
  if (!u) return [];
  if (u.rol?.nombre_rol === 'Administrador') return [...navItems];
  return Array.isArray(u.modulos_visibles) ? u.modulos_visibles : [];
}

export function AdminApp() {
  const { loading, isAuthenticated, user, logout } = useAuth();
  const [active, setActive] = useState('Dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  const irA = (item) => {
    setActive(item);
    setMobileMenuOpen(false);
  };

  const menuFiltrado = useMemo(() => itemsMenuVisibles(user), [user]);

  /** Tras venir del Catálogo completo con carrito, abrir módulo Ventas */
  useEffect(() => {
    if (!user) return;
    if (!menuFiltrado.includes('Ventas')) return;
    try {
      const raw = sessionStorage.getItem(STORAGE_CARRITO_PARA_VENTA);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!data?.items?.length) return;
      setActive('Ventas');
    } catch {
      try {
        sessionStorage.removeItem(STORAGE_CARRITO_PARA_VENTA);
      } catch {
        /* ignore */
      }
    }
  }, [user, menuFiltrado]);

  useEffect(() => {
    if (!user) return;
    if (menuFiltrado.length === 0) {
      if (active !== SIN_MODULOS) setActive(SIN_MODULOS);
      return;
    }
    if (!menuFiltrado.includes(active) || active === SIN_MODULOS) {
      setActive(menuFiltrado[0]);
    }
  }, [user, active, menuFiltrado]);

  if (loading) {
    return (
      <div className="min-h-screen bg-brand-light flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block h-10 w-10 animate-spin rounded-full border-4 border-brand-yellow border-t-transparent" />
          <p className="mt-4 text-sm text-slate-600">Cargando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  const renderPage = () => {
    if (active === SIN_MODULOS || menuFiltrado.length === 0) {
      return (
        <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-6 py-10 text-center shadow-sm">
          <p className="text-base font-semibold text-amber-950">Sin módulos del menú asignados</p>
          <p className="mt-2 text-sm text-amber-900/90">
            Su rol no tiene ninguna vista habilitada (incluido el panel principal). Pida al
            administrador que marque al menos un módulo en la gestión de roles.
          </p>
        </div>
      );
    }
    if (active === 'Productos') return <ProductosPage />;
    if (active === 'Categorías') return <CategoriasPage />;
    if (active === 'Marcas') return <MarcasPage />;
    if (active === 'Proveedores') return <ProveedoresPage />;
    if (active === 'Compras') return <ComprasPage />;
    if (active === 'Ventas') return <VentasPage />;
    if (active === 'Facturas') return <FacturasPage />;
    if (active === 'Usuarios') {
      if (user?.rol?.nombre_rol !== 'Administrador') return <DashboardPage />;
      return <UsuariosPage />;
    }
    if (active === 'Reportes') return <ReportesPage />;
    if (active === 'Historial') return <HistorialPage />;
    if (active === 'Garantías') return <GarantiasPage />;
    return <DashboardPage />;
  };

  return (
    <div className="min-h-screen bg-brand-light text-slate-900 flex">
      {/* Sidebar */}
      <aside className="hidden md:flex shrink-0 flex-col w-52 min-h-screen bg-brand-dark text-white shadow-lg">
        <div className="p-4 border-b border-slate-700 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <img
              src="/logo-mym-tecnologia.png"
              alt="M&M Tecnología"
              width={36}
              height={36}
              className="h-9 w-9 shrink-0 rounded-md object-contain"
            />
            <div className="leading-tight min-w-0">
              <div className="text-base font-semibold tracking-wide">
                MYM <span className="text-brand-yellow">Tecnología</span>
              </div>
              <div className="text-xs text-slate-300 truncate">
                Sistema de Inventario
              </div>
              {user?.nombre_usuario && (
                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                  {user.nombre_usuario}
                </div>
              )}
            </div>
          </div>
        </div>
        <nav className="flex-1 min-h-0 overflow-y-auto px-3 py-3">
          <ul className="space-y-1.5">
            {menuFiltrado.map((item) => (
              <li key={item}>
                <button
                  onClick={() => setActive(item)}
                  className={`w-full text-left px-2.5 py-2 rounded-lg text-[13px] font-medium leading-snug transition-colors ${
                    item === active
                      ? 'bg-brand-yellow text-brand-dark'
                      : 'text-slate-200 hover:bg-slate-700 hover:text-brand-yellow'
                  }`}
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="shrink-0 px-3 pt-2.5 pb-2 border-t border-slate-600/50">
          <Link
            to="/catalogo-completo"
            className="block w-full text-center px-2 py-2 rounded-lg text-[13px] font-semibold leading-tight border border-emerald-500/35 bg-slate-800/50 text-emerald-200 hover:bg-slate-700 hover:text-brand-yellow transition-colors"
          >
            Catálogo Completo
          </Link>
        </div>
        <div className="shrink-0 px-3 py-3 border-t border-slate-700 mt-auto">
          <button
            type="button"
            onClick={logout}
            className="w-full text-[13px] font-medium px-2 py-2 rounded-lg border border-rose-400/35 bg-slate-800/40 text-rose-300 hover:bg-rose-950/40 hover:border-rose-400/50 hover:text-rose-200 transition-colors"
          >
            Cerrar Sesión
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Header móvil: una sola fila + menú en panel lateral */}
        <header className="md:hidden sticky top-0 z-30 bg-brand-dark text-white shadow-md">
          <div className="mx-auto max-w-7xl px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 flex-1">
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
                <div className="text-[11px] text-slate-300 truncate">
                  Inventario y facturación
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="shrink-0 flex h-10 w-10 items-center justify-center rounded-lg border border-slate-600 bg-slate-800/50 text-white hover:bg-slate-700 focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-panel"
              aria-label="Abrir menú de navegación"
            >
              <span className="sr-only">Menú</span>
              <svg
                className="h-6 w-6"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <>
            <button
              type="button"
              className="fixed inset-0 z-40 bg-brand-dark/50 backdrop-blur-sm md:hidden"
              aria-label="Cerrar menú"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div
              id="mobile-nav-panel"
              className="fixed inset-y-0 right-0 z-50 flex w-[min(88vw,300px)] flex-col bg-brand-dark text-white shadow-2xl md:hidden"
              role="dialog"
              aria-modal="true"
              aria-labelledby="mobile-nav-title"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-700 px-4 py-3 shrink-0">
                <div className="flex items-center gap-3">
                  <MymBrandLogo variant="compact" />
                  <span id="mobile-nav-title" className="text-sm font-semibold text-white">
                    Navegación
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn-modal-close-x-on-dark"
                  aria-label="Cerrar menú"
                >
                  <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
              {user?.nombre_usuario && (
                <div className="px-4 py-2 text-xs text-slate-400 border-b border-slate-700/80 truncate">
                  {user.nombre_usuario}
                </div>
              )}
              <nav className="flex-1 min-h-0 overflow-y-auto p-3">
                <ul className="space-y-1">
                  {menuFiltrado.map((item) => (
                    <li key={item}>
                      <button
                        type="button"
                        onClick={() => irA(item)}
                        className={`w-full rounded-lg px-4 py-3 text-left text-sm font-medium transition-colors ${
                          item === active
                            ? 'bg-brand-yellow text-brand-dark'
                            : 'text-slate-200 hover:bg-slate-700 hover:text-brand-yellow'
                        }`}
                      >
                        {item}
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="mt-3 pt-3 border-t border-slate-600/50 shrink-0">
                  <Link
                    to="/catalogo-completo"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block w-full text-center rounded-lg border border-emerald-500/35 bg-slate-800/50 px-4 py-3 text-sm font-semibold text-emerald-200 hover:bg-slate-700 hover:text-brand-yellow transition-colors"
                  >
                    Catálogo Completo
                  </Link>
                </div>
              </nav>
              <div className="shrink-0 border-t border-slate-700 p-4">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="w-full rounded-lg border border-rose-400/35 bg-slate-800/40 px-4 py-3 text-sm font-medium text-rose-300 hover:bg-rose-950/40 hover:border-rose-400/50 hover:text-rose-200 transition-colors"
                >
                  Cerrar sesión
                </button>
              </div>
            </div>
          </>
        )}

        <main className="flex-1 min-w-0">
          <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-6">
            <Suspense
              fallback={
                <div className="flex items-center justify-center py-16 text-sm text-slate-600">
                  <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-brand-yellow border-t-transparent mr-3" />
                  Cargando vista…
                </div>
              }
            >
              {renderPage()}
            </Suspense>
          </div>
        </main>

        <footer className="bg-white border-t border-slate-200 py-3 text-center text-xs text-slate-500">
          © {new Date().getFullYear()} MYM Tecnología – Sistema de Inventario y Facturación
        </footer>
      </div>

      <BloqueoPantallaFlotante />
    </div>
  );
}

