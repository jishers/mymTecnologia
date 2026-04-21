/**
 * Llamadas públicas al backend (catálogo). Sin rutas de administración.
 * El query `catalogo_tienda` lo usa el backend para filtrar productos del catálogo.
 */
import { apiUrl } from '../config/api.js';

export async function fetchProductosCatalogo(params = {}) {
  const q = new URLSearchParams({
    catalogo_tienda: '1',
    limit: String(params.limit || 500),
    page: String(params.page || 1)
  });
  if (params.id_categoria) q.set('id_categoria', String(params.id_categoria));
  if (params.id_marca) q.set('id_marca', String(params.id_marca));
  if (params.buscar != null && String(params.buscar).trim() !== '') {
    q.set('buscar', String(params.buscar).trim());
  }
  if (params.precio_min != null && params.precio_min !== '') {
    q.set('precio_min', String(params.precio_min));
  }
  if (params.precio_max != null && params.precio_max !== '') {
    q.set('precio_max', String(params.precio_max));
  }
  const res = await fetch(`${apiUrl('/api/productos')}?${q}`);
  if (!res.ok) throw new Error('No se pudieron cargar los productos');
  const data = await res.json();
  const lista = data.data || data.productos || [];
  return { productos: Array.isArray(lista) ? lista : [], total: data.total ?? 0 };
}

export async function fetchProductoPorId(id) {
  const res = await fetch(apiUrl(`/api/productos/${id}`));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('No se pudo cargar el producto');
  return res.json();
}

export async function fetchCategoriasActivas() {
  const res = await fetch(`${apiUrl('/api/categorias')}?estado=activo`);
  if (!res.ok) return [];
  const d = await res.json();
  return Array.isArray(d) ? d : [];
}

export async function fetchMarcasActivas() {
  const res = await fetch(`${apiUrl('/api/marcas')}?estado=activo`);
  if (!res.ok) return [];
  const d = await res.json();
  return Array.isArray(d) ? d : [];
}

export async function fetchRankingVentas() {
  const res = await fetch(apiUrl('/api/productos/mas-vendidos'));
  if (!res.ok) return [];
  const d = await res.json();
  return Array.isArray(d) ? d : [];
}
