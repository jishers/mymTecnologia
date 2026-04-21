import React from 'react';
import { Routes, Route } from 'react-router-dom';
import { CatalogoCartProvider } from './CatalogoCartContext.jsx';
import { CatalogoLayout } from './CatalogoLayout.jsx';
import { CatalogoHome } from './pages/CatalogoHome.jsx';
import { CatalogoProducto } from './pages/CatalogoProducto.jsx';
import { CatalogoCarrito } from './pages/CatalogoCarrito.jsx';

export function CatalogoCompletoApp() {
  return (
    <CatalogoCartProvider>
      <Routes>
        <Route element={<CatalogoLayout />}>
          <Route index element={<CatalogoHome />} />
          <Route path="producto/:id" element={<CatalogoProducto />} />
          <Route path="carrito" element={<CatalogoCarrito />} />
        </Route>
      </Routes>
    </CatalogoCartProvider>
  );
}
