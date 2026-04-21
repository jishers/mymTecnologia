import React, { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

/** Compatibilidad: enlaces antiguos /tienda/… → /catalogo-completo/… */
function RedirigirDesdeTienda() {
  const { pathname, search } = useLocation();
  const tail = pathname.replace(/^\/tienda/, '') || '/';
  const dest =
    tail === '/' ? `/catalogo-completo${search}` : `/catalogo-completo${tail}${search}`;
  return <Navigate to={dest} replace />;
}

const AdminApp = lazy(() =>
  import('./AdminApp.jsx').then((m) => ({ default: m.AdminApp }))
);
const CatalogoCompletoApp = lazy(() =>
  import('./catalogo_completo/CatalogoCompletoApp.jsx').then((m) => ({
    default: m.CatalogoCompletoApp
  }))
);

function Cargando() {
  return (
    <div className="min-h-screen bg-brand-light flex items-center justify-center">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-yellow border-t-transparent" />
    </div>
  );
}

export default function App() {
  return (
    <Suspense fallback={<Cargando />}>
      <Routes>
        <Route path="/catalogo-completo/*" element={<CatalogoCompletoApp />} />
        <Route path="/tienda/*" element={<RedirigirDesdeTienda />} />
        <Route path="/shop" element={<Navigate to="/catalogo-completo" replace />} />
        <Route path="/shop/*" element={<Navigate to="/catalogo-completo" replace />} />
        <Route path="/*" element={<AdminApp />} />
      </Routes>
    </Suspense>
  );
}
