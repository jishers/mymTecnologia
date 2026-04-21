import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatCOP } from '../../utils/currency.js';
import { useCatalogoCart } from '../CatalogoCartContext.jsx';
import { CATALOGO_COMPLETO_PATH } from '../routes.js';

export function DestacadosCarousel({ productos }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [mensaje, setMensaje] = useState(null);
  const { agregar } = useCatalogoCart();
  const base = CATALOGO_COMPLETO_PATH;

  if (!productos || productos.length === 0) {
    return null;
  }

  const producto = productos[currentIndex];
  const stock = Math.max(0, Math.floor(Number(producto.stock_actual) || 0));
  const precio = Number(producto.precio_producto_venta) || 0;
  const sinStock = stock <= 0;

  // Movimiento automático continuo
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % productos.length);
    }, 4000); // Cambia cada 4 segundos
    return () => clearInterval(interval);
  }, [productos.length]);

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 1 + productos.length) % productos.length);
  };

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 1) % productos.length);
  };

  const handleAgregar = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (sinStock) return;
    const r = agregar(producto, 1);
    if (r.ok) {
      setMensaje('Agregado al carrito');
      setTimeout(() => setMensaje(null), 2000);
    } else {
      setMensaje(r.mensaje || 'No se pudo agregar');
    }
  };

  return (
    <div className="relative mb-12">
      {/* Carousel container */}
      <div className="relative w-full rounded-xl overflow-hidden bg-slate-100 aspect-square max-w-md mx-auto">
        {/* Image */}
        <div className="w-full h-full flex items-center justify-center relative group">
          {producto.imagen ? (
            <img
              src={producto.imagen}
              alt={producto.nombre_producto}
              className="w-full h-full object-contain transition-transform duration-300"
            />
          ) : (
            <div className="flex items-center justify-center text-slate-400 text-lg">
              Sin imagen
            </div>
          )}

          {/* Badge de agotado */}
          {sinStock && (
            <span className="absolute top-4 right-4 rounded-md bg-brand-dark/85 text-white text-xs font-semibold px-3 py-1.5">
              Agotado
            </span>
          )}

          {/* Hover overlay with product info */}
          <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 to-transparent flex flex-col justify-end p-6 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
            <Link
              to={`${base}/producto/${producto.id_producto}`}
              className="font-bold text-white text-lg line-clamp-2 hover:text-brand-yellow"
            >
              {producto.nombre_producto}
            </Link>
            <p className="text-brand-yellow font-bold text-xl mt-2">
              {formatCOP(precio)}
            </p>
            <p className="text-slate-200 text-sm mt-1">
              {sinStock ? 'Sin unidades' : `${stock} disponible${stock === 1 ? '' : 's'}`}
            </p>

            {/* Action buttons */}
            <div className="flex gap-2 mt-4">
              <button
                type="button"
                disabled={sinStock}
                onClick={handleAgregar}
                className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                  sinStock
                    ? 'bg-slate-400 text-slate-600 cursor-not-allowed'
                    : 'bg-brand-yellow text-brand-dark hover:bg-yellow-400'
                }`}
              >
                {sinStock ? 'Sin stock' : 'Agregar'}
              </button>
              <Link
                to={`${base}/producto/${producto.id_producto}`}
                className="flex-1 rounded-lg border border-brand-yellow bg-white/10 text-white px-3 py-2 text-sm font-semibold transition-colors hover:bg-white/20"
              >
                Detalles
              </Link>
            </div>

            {mensaje && (
              <p
                className={`text-center text-xs mt-2 ${
                  mensaje.includes('Agregado') ? 'text-emerald-300' : 'text-red-300'
                }`}
              >
                {mensaje}
              </p>
            )}
          </div>
        </div>

        {/* Previous button */}
        <button
          onClick={handlePrev}
          className="absolute left-4 top-1/2 -translate-y-1/2 z-10 rounded-full bg-white/80 p-2 hover:bg-white transition-colors"
          aria-label="Anterior"
        >
          <svg
            className="w-6 h-6 text-slate-900"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 19l-7-7 7-7"
            />
          </svg>
        </button>

        {/* Next button */}
        <button
          onClick={handleNext}
          className="absolute right-4 top-1/2 -translate-y-1/2 z-10 rounded-full bg-white/80 p-2 hover:bg-white transition-colors"
          aria-label="Siguiente"
        >
          <svg
            className="w-6 h-6 text-slate-900"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 5l7 7-7 7"
            />
          </svg>
        </button>
      </div>

      {/* Indicators/Thumbnails */}
      <div className="flex justify-center gap-2 mt-4 flex-wrap">
        {productos.map((p, idx) => (
          <button
            key={idx}
            onClick={() => {
              setCurrentIndex(idx);
              setAutoplay(false);
            }}
            className={`relative rounded-lg overflow-hidden transition-all ${
              idx === currentIndex ? 'ring-2 ring-brand-yellow' : 'opacity-70 hover:opacity-100'
            }`}
            style={{ width: '80px', height: '60px' }}
          >
            {p.imagen ? (
              <img src={p.imagen} alt="" className="w-full h-full object-contain bg-slate-100" />
            ) : (
              <div className="w-full h-full bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                Sin img
              </div>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
