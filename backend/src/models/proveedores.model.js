import pool from '../config/database.js';

export const obtenerProveedores = async (filtro = 'activo', opts = {}) => {
  const buscar = opts.buscar != null ? String(opts.buscar).trim() : '';
  const tipoDoc = opts.tipo_documento != null ? String(opts.tipo_documento).trim().toUpperCase() : '';

  let sql = 'SELECT * FROM proveedores WHERE 1=1';
  const params = [];

  if (filtro === 'activo' || filtro === 'inactivo') {
    sql += ' AND estado = ?';
    params.push(filtro);
  }

  if (tipoDoc === 'CC' || tipoDoc === 'NIT') {
    sql += ' AND tipo_documento = ?';
    params.push(tipoDoc);
  }

  if (buscar) {
    const term = `%${buscar}%`;
    sql +=
      ' AND (nombre_proveedor LIKE ? OR numero_documento LIKE ? OR COALESCE(ciudad, "") LIKE ? OR COALESCE(telefono, "") LIKE ? OR COALESCE(correo, "") LIKE ?)';
    params.push(term, term, term, term, term);
  }

  sql += ' ORDER BY nombre_proveedor ASC';
  const [rows] = await pool.query(sql, params);
  return rows;
};

/* OBTENER PROVEEDOR POR ID */
export const obtenerProveedorPorId = async (id) => {
  const [rows] = await pool.query(
    `SELECT * FROM proveedores WHERE id_proveedor = ?`,
    [id]
  );
  return rows[0];
};

/* CREAR PROVEEDOR */
export const crearProveedor = async (proveedor) => {
  const {
    id_usuario,
    nombre_proveedor,
    tipo_documento,
    numero_documento,
    telefono,
    correo,
    direccion,
    ciudad,
    metodo_pago,
    tiempo_entrega_dias,
    observaciones
  } = proveedor;

  const [result] = await pool.query(
    `INSERT INTO proveedores (
      id_usuario,
      nombre_proveedor,
      tipo_documento,
      numero_documento,
      telefono,
      correo,
      direccion,
      ciudad,
      metodo_pago,
      tiempo_entrega_dias,
      observaciones
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id_usuario || null,
      nombre_proveedor,
      tipo_documento,
      numero_documento,
      telefono || null,
      correo || null,
      direccion || null,
      ciudad || null,
      metodo_pago || 'Efectivo',
      tiempo_entrega_dias || null,
      observaciones || null
    ]
  );

  return result;
};

/* ACTUALIZAR PROVEEDOR (todos los campos editables según esquema) */
export const actualizarProveedor = async (id, proveedor) => {
  const {
    id_usuario,
    nombre_proveedor,
    tipo_documento,
    numero_documento,
    telefono,
    correo,
    direccion,
    ciudad,
    estado,
    metodo_pago,
    tiempo_entrega_dias,
    observaciones
  } = proveedor;

  const [result] = await pool.query(
    `UPDATE proveedores SET
      id_usuario = ?,
      nombre_proveedor = ?,
      tipo_documento = ?,
      numero_documento = ?,
      telefono = ?,
      correo = ?,
      direccion = ?,
      ciudad = ?,
      estado = ?,
      metodo_pago = ?,
      tiempo_entrega_dias = ?,
      observaciones = ?
     WHERE id_proveedor = ?`,
    [
      id_usuario ?? null,
      nombre_proveedor,
      tipo_documento,
      numero_documento,
      telefono || null,
      correo || null,
      direccion || null,
      ciudad || null,
      estado || 'activo',
      metodo_pago || 'Efectivo',
      tiempo_entrega_dias ?? null,
      observaciones || null,
      id
    ]
  );

  return result;
};

/* ELIMINAR PROVEEDOR (LÓGICO) */
export const eliminarProveedor = async (id) => {
  const [result] = await pool.query(
    `UPDATE proveedores
     SET estado = 'inactivo'
     WHERE id_proveedor = ?`,
    [id]
  );

  return result;
};

export const obtenerProveedorActivoPorId = async (id) => {
  const [rows] = await pool.query(
    `SELECT id_proveedor FROM proveedores 
     WHERE id_proveedor = ? AND estado = 'activo'`,
    [id]
  );
  return rows[0];
};

export const obtenerProductoActivoPorId = async (id) => {
  const [rows] = await pool.query(
    `SELECT id_producto FROM productos 
     WHERE id_producto = ? AND estado = 'activo'`,
    [id]
  );
  return rows[0];
};
