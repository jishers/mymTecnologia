import pool from '../config/database.js';

export const obtenerMarcas = async (estado = null, opts = {}) => {
  const buscar = opts.buscar != null ? String(opts.buscar).trim() : '';

  let q = 'SELECT id_marca, nombre_marca, estado FROM marcas WHERE 1=1';
  const params = [];
  if (estado) {
    q += ' AND estado = ?';
    params.push(estado);
  }
  if (buscar) {
    const term = `%${buscar.toLowerCase()}%`;
    q += ' AND LOWER(nombre_marca) LIKE ?';
    params.push(term);
  }
  q += ' ORDER BY nombre_marca ASC';
  const [rows] = await pool.query(q, params);
  return rows;
};

export const obtenerMarcaPorId = async (id_marca) => {
  const [rows] = await pool.query(
    'SELECT id_marca, nombre_marca, estado FROM marcas WHERE id_marca = ?',
    [id_marca]
  );
  return rows[0] || null;
};

export const crearMarca = async ({ nombre_marca, estado = 'activo' }) => {
  const nombre = String(nombre_marca ?? '').trim();
  const [result] = await pool.query(
    `INSERT INTO marcas (nombre_marca, estado) VALUES (?, ?)`,
    [nombre, estado === 'inactivo' ? 'inactivo' : 'activo']
  );
  return result;
};

export const actualizarMarca = async (id_marca, datos) => {
  const { nombre_marca, estado } = datos;
  const updates = [];
  const params = [];

  if (nombre_marca !== undefined) {
    updates.push('nombre_marca = ?');
    params.push(String(nombre_marca).trim());
  }
  if (estado !== undefined) {
    updates.push('estado = ?');
    params.push(estado === 'inactivo' ? 'inactivo' : 'activo');
  }

  if (updates.length === 0) {
    throw new Error('No hay campos para actualizar');
  }

  params.push(id_marca);
  const [result] = await pool.query(
    `UPDATE marcas SET ${updates.join(', ')} WHERE id_marca = ?`,
    params
  );
  return result;
};

export const eliminarMarcaLogico = async (id_marca) => {
  const [result] = await pool.query(
    `UPDATE marcas SET estado = 'inactivo' WHERE id_marca = ?`,
    [id_marca]
  );
  return result;
};
