import pool from '../config/database.js';

/* OBTENER SIGUIENTE NÚMERO DE FACTURA */
export const obtenerSiguienteNumeroFactura = async () => {
  const [rows] = await pool.query(
    'SELECT IFNULL(MAX(numero_factura), 0) AS max_num FROM facturas'
  );
  return rows[0].max_num + 1;
};

/* CREAR FACTURA PARA UNA VENTA */
export const crearFactura = async (id_venta, total) => {
  const numero_factura = await obtenerSiguienteNumeroFactura();

  const [result] = await pool.query(
    `INSERT INTO facturas (numero_factura, id_venta, total)
     VALUES (?, ?, ?)`,
    [numero_factura, id_venta, total]
  );

  return {
    id_factura: result.insertId,
    numero_factura
  };
};

/* OBTENER FACTURA POR ID */
export const obtenerFacturaPorId = async (id_factura) => {
  const [rows] = await pool.query(
    `SELECT f.*, v.fecha_venta, v.metodo_pago, v.id_cliente
     FROM facturas f
     JOIN ventas v ON f.id_venta = v.id_venta
     WHERE f.id_factura = ?`,
    [id_factura]
  );
  return rows[0];
};

/* OBTENER FACTURA POR VENTA */
export const obtenerFacturaPorVenta = async (id_venta) => {
  const [rows] = await pool.query(
    `SELECT * FROM facturas WHERE id_venta = ?`,
    [id_venta]
  );
  return rows[0];
};

/* LISTAR FACTURAS (PAGINADO Y FILTROS) */
export const listarFacturas = async (filtros = {}, limit = 20, offset = 0) => {
  const fromSql = `FROM facturas f
     INNER JOIN ventas v ON f.id_venta = v.id_venta
     LEFT JOIN clientes c ON v.id_cliente = c.id_cliente`;

  let where = 'WHERE 1=1';
  const params = [];

  if (filtros.estado) {
    where += ' AND f.estado = ?';
    params.push(filtros.estado);
  }
  if (filtros.desde) {
    where += ' AND DATE(f.fecha_emision) >= ?';
    params.push(filtros.desde);
  }
  if (filtros.hasta) {
    where += ' AND DATE(f.fecha_emision) <= ?';
    params.push(filtros.hasta);
  }

  const idFact = filtros.id_factura;
  if (idFact !== undefined && idFact !== null && String(idFact).trim() !== '') {
    const n = parseInt(idFact, 10);
    if (Number.isFinite(n)) {
      where += ' AND f.id_factura = ?';
      params.push(n);
    }
  }

  const idVenta = filtros.id_venta;
  if (idVenta !== undefined && idVenta !== null && String(idVenta).trim() !== '') {
    const n = parseInt(idVenta, 10);
    if (Number.isFinite(n)) {
      where += ' AND f.id_venta = ?';
      params.push(n);
    }
  }

  const numF = filtros.numero_factura;
  if (numF !== undefined && numF !== null && String(numF).trim() !== '') {
    const n = parseInt(numF, 10);
    if (Number.isFinite(n)) {
      where += ' AND f.numero_factura = ?';
      params.push(n);
    }
  }

  const buscar =
    filtros.buscar != null ? String(filtros.buscar).trim() : '';
  if (buscar !== '') {
    const term = `%${buscar}%`;
    where += ` AND (
      CONCAT(COALESCE(c.nombre_cliente,''), ' ', COALESCE(c.apellido_cliente,'')) LIKE ?
      OR COALESCE(c.numero_documento,'') LIKE ?
      OR CAST(f.numero_factura AS CHAR) LIKE ?
      OR CAST(f.id_factura AS CHAR) LIKE ?
      OR CAST(f.id_venta AS CHAR) LIKE ?
    )`;
    params.push(term, term, term, term, term);
  }

  const [totalRows] = await pool.query(
    `SELECT COUNT(*) AS total ${fromSql} ${where}`,
    params
  );
  const total = totalRows[0].total;

  const [rows] = await pool.query(
    `SELECT f.*, v.fecha_venta, v.metodo_pago, v.id_cliente,
            c.nombre_cliente, c.apellido_cliente, c.tipo_documento, c.numero_documento
     ${fromSql}
     ${where}
     ORDER BY f.fecha_emision DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return {
    facturas: rows,
    total
  };
};

