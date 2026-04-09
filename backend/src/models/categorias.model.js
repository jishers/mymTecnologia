import pool from '../config/database.js';

/* LISTAR CATEGORÍAS */
export const obtenerCategorias = async (estado = null, opts = {}) => {
  const buscar = opts.buscar != null ? String(opts.buscar).trim() : '';

  let query = `
    SELECT c.*
    FROM categorias c
    WHERE 1=1
  `;
  const params = [];

  if (estado) {
    query += ' AND c.estado = ?';
    params.push(estado);
  }

  if (buscar) {
    const term = `%${buscar}%`;
    query +=
      ' AND (c.nombre_categoria LIKE ? OR COALESCE(c.descripcion, "") LIKE ?)';
    params.push(term, term);
  }

  query += ' ORDER BY c.nombre_categoria ASC';
  const [rows] = await pool.query(query, params);
  return rows;
};

/* CREAR CATEGORÍA */
export const crearCategoria = async (categoria) => {
  const { nombre_categoria, descripcion, estado = 'activo' } = categoria;

  const [result] = await pool.query(
    `INSERT INTO categorias (nombre_categoria, descripcion, estado)
     VALUES (?, ?, ?)`,
    [nombre_categoria, descripcion, estado]
  );

  return result;
};

/* ACTUALIZAR CATEGORÍA */
export const actualizarCategoria = async (id, categoria) => {
  const { nombre_categoria, descripcion, estado } = categoria;

  const updates = [];
  const params = [];

  if (nombre_categoria !== undefined) {
    updates.push('nombre_categoria = ?');
    params.push(nombre_categoria);
  }
  if (descripcion !== undefined) {
    updates.push('descripcion = ?');
    params.push(descripcion);
  }
  if (estado !== undefined) {
    updates.push('estado = ?');
    params.push(estado);
  }

  if (updates.length === 0) {
    throw new Error('No hay campos para actualizar');
  }

  params.push(id);

  const [result] = await pool.query(
    `UPDATE categorias SET ${updates.join(', ')} WHERE id_categoria = ?`,
    params
  );

  return result;
};

/* ELIMINAR CATEGORÍA (LÓGICO) */
export const eliminarCategoria = async (id) => {
  const [result] = await pool.query(
    `UPDATE categorias
     SET estado = 'inactivo'
     WHERE id_categoria = ?`,
    [id]
  );

  return result;
};

/** Cuántos productos activos usan esta categoría (bloquea eliminación lógica). */
export const contarProductosActivosPorCategoria = async (id_categoria) => {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS total
     FROM productos
     WHERE id_categoria = ?
     AND estado = 'activo'`,
    [id_categoria]
  );

  return Number(rows[0]?.total) || 0;
};
