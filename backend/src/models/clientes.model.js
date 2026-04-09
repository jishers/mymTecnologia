import pool from '../config/database.js';

/* LISTAR CLIENTES (con filtro estado) */
export const obtenerClientes = async (estado = null) => {
  let sql = `SELECT id_cliente, nombre_cliente, apellido_cliente, tipo_documento, numero_documento, correo, telefono, direccion, ciudad, fecha_registro, estado FROM clientes WHERE 1=1`;
  const params = [];

  if (estado) {
    sql += ` AND estado = ?`;
    params.push(estado);
  }

  sql += ` ORDER BY fecha_registro DESC`;
  const [rows] = await pool.query(sql, params);
  return rows;
};

/* OBTENER CLIENTE POR ID */
export const obtenerClientePorId = async (id) => {
  const [rows] = await pool.query(
    `SELECT id_cliente, nombre_cliente, apellido_cliente, tipo_documento, numero_documento, correo, telefono, direccion, ciudad, fecha_registro, estado 
     FROM clientes 
     WHERE id_cliente = ?`,
    [id]
  );
  return rows[0];
};

/* OBTENER CLIENTE ACTIVO POR ID (para ventas) */
export const obtenerClienteActivoPorId = async (id) => {
  const [rows] = await pool.query(
    `SELECT id_cliente FROM clientes 
     WHERE id_cliente = ? AND estado = 'activo'`,
    [id]
  );
  return rows[0];
};

/* CREAR CLIENTE */
export const crearCliente = async (cliente) => {
  const {
    nombre_cliente,
    apellido_cliente,
    tipo_documento,
    numero_documento,
    correo,
    contraseña,
    telefono,
    direccion,
    ciudad
  } = cliente;

  const [result] = await pool.query(
    `INSERT INTO clientes (
      nombre_cliente,
      apellido_cliente,
      tipo_documento,
      numero_documento,
      correo,
      contraseña,
      telefono,
      direccion,
      ciudad
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      nombre_cliente,
      apellido_cliente,
      tipo_documento,
      numero_documento,
      correo || null,
      contraseña,
      telefono || null,
      direccion || null,
      ciudad != null && String(ciudad).trim() !== '' ? String(ciudad).trim() : null
    ]
  );

  return result;
};

/* ACTUALIZAR CLIENTE (campos opcionales) */
export const actualizarCliente = async (id, cliente) => {
  const actual = await obtenerClientePorId(id);
  if (!actual) return { affectedRows: 0 };

  const {
    nombre_cliente = actual.nombre_cliente,
    apellido_cliente = actual.apellido_cliente,
    tipo_documento = actual.tipo_documento,
    numero_documento = actual.numero_documento,
    correo = actual.correo,
    telefono = actual.telefono,
    direccion = actual.direccion,
    ciudad = actual.ciudad,
    estado = actual.estado
  } = cliente;

  const ciudadVal =
    ciudad === undefined
      ? actual.ciudad
      : ciudad != null && String(ciudad).trim() !== ''
        ? String(ciudad).trim()
        : null;

  const [result] = await pool.query(
    `UPDATE clientes SET
      nombre_cliente = ?,
      apellido_cliente = ?,
      tipo_documento = ?,
      numero_documento = ?,
      correo = ?,
      telefono = ?,
      direccion = ?,
      ciudad = ?,
      estado = ?
     WHERE id_cliente = ?`,
    [
      nombre_cliente,
      apellido_cliente,
      tipo_documento,
      numero_documento,
      correo,
      telefono,
      direccion,
      ciudadVal,
      estado,
      id
    ]
  );

  return result;
};

/* ELIMINAR CLIENTE (LÓGICO) */
export const eliminarCliente = async (id) => {
  const [result] = await pool.query(
    `UPDATE clientes SET estado = 'inactivo' WHERE id_cliente = ?`,
    [id]
  );
  return result;
};
