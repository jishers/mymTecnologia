import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

const CatalogoCartContext = createContext(null);

const STORAGE_KEY = 'mym_catalogo_completo_carrito_v1';

function leerStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const p = JSON.parse(raw);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
}

function guardarStorage(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* ignore */
  }
}

export function CatalogoCartProvider({ children }) {
  const [items, setItems] = useState(() => leerStorage());

  useEffect(() => {
    guardarStorage(items);
  }, [items]);

  const totalUnidades = useMemo(
    () => items.reduce((s, i) => s + (Number(i.cantidad) || 0), 0),
    [items]
  );

  const totalPrecio = useMemo(
    () =>
      items.reduce(
        (s, i) => s + (Number(i.precio_unitario) || 0) * (Number(i.cantidad) || 0),
        0
      ),
    [items]
  );

  const sincronizarStock = useCallback((producto) => {
    if (!producto?.id_producto) return;
    setItems((prev) =>
      prev.map((linea) =>
        linea.id_producto === producto.id_producto
          ? {
              ...linea,
              stock_actual: producto.stock_actual,
              precio_unitario: producto.precio_producto_venta ?? linea.precio_unitario
            }
          : linea
      )
    );
  }, []);

  const agregar = useCallback((producto, cantidad = 1) => {
    const stock = Math.max(0, Math.floor(Number(producto.stock_actual) || 0));
    if (stock <= 0) {
      return { ok: false, mensaje: 'Producto sin stock disponible' };
    }
    const q = Math.max(1, Math.floor(Number(cantidad) || 1));
    let mensaje = null;

    setItems((prev) => {
      const idx = prev.findIndex((x) => x.id_producto === producto.id_producto);
      const base = {
        id_producto: producto.id_producto,
        nombre_producto: producto.nombre_producto,
        precio_unitario: Number(producto.precio_producto_venta) || 0,
        stock_actual: stock,
        imagen: producto.imagen || null
      };

      if (idx === -1) {
        if (q > stock) {
          mensaje = `Solo hay ${stock} unidad${stock === 1 ? '' : 'es'} disponibles en stock`;
        }
        return [...prev, { ...base, cantidad: Math.min(q, stock) }];
      }

      const actual = prev[idx];
      const totalDeseado = (Number(actual.cantidad) || 0) + q;
      const nuevaCant = Math.min(stock, totalDeseado);
      if (totalDeseado > stock) {
        mensaje = `Solo hay ${stock} unidad${stock === 1 ? '' : 'es'} disponibles en stock`;
      }
      const next = [...prev];
      next[idx] = { ...actual, ...base, cantidad: nuevaCant };
      return next;
    });

    return mensaje ? { ok: false, mensaje } : { ok: true };
  }, []);

  const actualizarCantidad = useCallback((idProducto, cantidad) => {
    const c = Math.max(1, Math.floor(Number(cantidad) || 1));
    setItems((prev) =>
      prev.map((linea) => {
        if (linea.id_producto !== idProducto) return linea;
        const max = Math.max(1, Math.floor(Number(linea.stock_actual) || 0));
        return { ...linea, cantidad: Math.min(c, max) };
      })
    );
  }, []);

  const quitar = useCallback((idProducto) => {
    setItems((prev) => prev.filter((x) => x.id_producto !== idProducto));
  }, []);

  const vaciar = useCallback(() => setItems([]), []);

  const value = useMemo(
    () => ({
      items,
      totalUnidades,
      totalPrecio,
      agregar,
      actualizarCantidad,
      quitar,
      vaciar,
      sincronizarStock
    }),
    [
      items,
      totalUnidades,
      totalPrecio,
      agregar,
      actualizarCantidad,
      quitar,
      vaciar,
      sincronizarStock
    ]
  );

  return (
    <CatalogoCartContext.Provider value={value}>{children}</CatalogoCartContext.Provider>
  );
}

export function useCatalogoCart() {
  const ctx = useContext(CatalogoCartContext);
  if (!ctx) throw new Error('useCatalogoCart debe usarse dentro de CatalogoCartProvider');
  return ctx;
}
