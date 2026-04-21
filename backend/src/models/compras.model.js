import pool from '../config/database.js';
import { aplicarDeltaStockProducto } from './productos.model.js';

/**
 * Con el tiempo de entrega (días) del proveedor: se puede anular la compra solo
 * hasta el día calendario fecha_compra + días (inclusive). Sin valor en BD → sin tope.
 */
export const compraPuedeAnularPorPlazoEntrega = (compra) => {
  if (compra?.estado && compra.estado !== 'registrada') return false;
  const raw = compra?.proveedor_tiempo_entrega_dias;
  if (raw == null || raw === '') return true;
  const dias = Number(raw);
  if (!Number.isFinite(dias) || dias < 0) return true;

  const fc = compra.fecha_compra;
  if (fc == null) return true;
  const base = new Date(fc);
  if (Number.isNaN(base.getTime())) return true;

  const limite = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate()
  );
  limite.setDate(limite.getDate() + dias);

  const ahora = new Date();
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  return hoy.getTime() <= limite.getTime();
};

/* CREAR COMPRA */
export const crearCompra = async (connection, id_proveedor) => {
  const [result] = await connection.query(
    `INSERT INTO compras (id_proveedor) VALUES (?)`,
    [id_proveedor]
  );
  return result.insertId;
};

/* AGREGAR DETALLE */
export const agregarDetalleCompra = async (connection, detalle) => {
  const {
    id_compra,
    id_producto,
    cantidad,
    precio_unitario,
    precio_lista_con_iva,
    descuento_pct
  } = detalle;

  await connection.query(
    `INSERT INTO detalle_compra_producto
     (id_compra, id_producto, cantidad, precio_unitario, precio_lista_con_iva, descuento_pct)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      id_compra,
      id_producto,
      cantidad,
      precio_unitario,
      precio_lista_con_iva != null ? precio_lista_con_iva : null,
      descuento_pct != null ? Number(descuento_pct) : 0
    ]
  );
};

/* AUMENTAR STOCK */
export const aumentarStockProducto = async (connection, id_producto, cantidad) => {
  await connection.query(
    `UPDATE productos
     SET stock_actual = stock_actual + ?
     WHERE id_producto = ?`,
    [cantidad, id_producto]
  );
};

/* ACTUALIZAR TOTAL */
export const actualizarTotalCompra = async (connection, id_compra) => {
  /* Total pagado al proveedor (suma de cant × precio unitario pagado). */
  await connection.query(
    `UPDATE compras c
     SET total_compra = (
       SELECT COALESCE(SUM(subtotal), 0)
       FROM detalle_compra_producto
       WHERE id_compra = c.id_compra
     )
     WHERE c.id_compra = ?`,
    [id_compra]
  );
};

/* LISTAR COMPRAS */
export const obtenerCompras = async (filtros = {}, limit = 50, offset = 0) => {
  let where = 'WHERE 1=1';
  const params = [];

  if (filtros.estado) {
    where += ' AND c.estado = ?';
    params.push(filtros.estado);
  }
  if (filtros.id_proveedor) {
    where += ' AND c.id_proveedor = ?';
    params.push(filtros.id_proveedor);
  }
  if (filtros.desde) {
    where += ' AND DATE(c.fecha_compra) >= ?';
    params.push(filtros.desde);
  }
  if (filtros.hasta) {
    where += ' AND DATE(c.fecha_compra) <= ?';
    params.push(filtros.hasta);
  }

  const [totalRows] = await pool.query(
    `SELECT COUNT(*) AS total FROM compras c ${where}`,
    params
  );
  const total = totalRows[0].total;

  const [rows] = await pool.query(
    `SELECT c.*, p.nombre_proveedor, p.tipo_documento AS prov_tipo_doc, p.numero_documento AS prov_num_doc
     FROM compras c
     LEFT JOIN proveedores p ON c.id_proveedor = p.id_proveedor
     ${where}
     ORDER BY c.fecha_compra DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return { compras: rows, total };
};

/* OBTENER COMPRA POR ID CON DETALLE */
export const obtenerCompraPorId = async (id) => {
  const [compraRows] = await pool.query(
    `SELECT c.*, p.nombre_proveedor, p.telefono AS prov_telefono, p.correo AS prov_correo,
            p.tiempo_entrega_dias AS proveedor_tiempo_entrega_dias
     FROM compras c
     LEFT JOIN proveedores p ON c.id_proveedor = p.id_proveedor
     WHERE c.id_compra = ?`,
    [id]
  );

  const compra = compraRows[0];
  if (!compra) return null;

  compra.puede_anular_por_plazo_entrega = compraPuedeAnularPorPlazoEntrega(compra);

  const [detalleRows] = await pool.query(
    `SELECT d.*, pr.nombre_producto, pr.estado AS producto_estado
     FROM detalle_compra_producto d
     JOIN productos pr ON d.id_producto = pr.id_producto
     WHERE d.id_compra = ?
     ORDER BY d.id_detalle_compra_producto`,
    [id]
  );

  const tieneProductosStandby = detalleRows.some(
    (r) => String(r.producto_estado || '').toLowerCase() === 'standby'
  );
  compra.tiene_productos_standby = tieneProductosStandby;
  compra.compra_autorizada_inventario =
    compra.estado === 'registrada' && !tieneProductosStandby;

  compra.puede_anular =
    compra.estado === 'registrada' &&
    compra.puede_anular_por_plazo_entrega &&
    tieneProductosStandby;

  compra.detalle = detalleRows;
  return compra;
};

/**
 * Anula una compra registrada: revierte stock por cada línea y guarda el motivo.
 * Debe ejecutarse dentro de una transacción (misma `connection`).
 */
export const anularCompraEnTransaccion = async (connection, id_compra, motivoAnulacion) => {
  const idNum = parseInt(id_compra, 10);
  if (!Number.isFinite(idNum)) {
    throw new Error('ID de compra inválido');
  }

  const [cRows] = await connection.query(
    `SELECT id_compra, estado FROM compras WHERE id_compra = ? FOR UPDATE`,
    [idNum]
  );
  if (!cRows.length) {
    throw new Error('Compra no encontrada');
  }
  if (cRows[0].estado !== 'registrada') {
    throw new Error('Solo se pueden anular compras en estado «registrada»');
  }

  const [estadosProd] = await connection.query(
    `SELECT pr.estado
     FROM detalle_compra_producto d
     JOIN productos pr ON d.id_producto = pr.id_producto
     WHERE d.id_compra = ?`,
    [idNum]
  );
  const tieneStandby = estadosProd.some(
    (r) => String(r.estado || '').toLowerCase() === 'standby'
  );
  if (!tieneStandby) {
    throw new Error(
      'La compra ya está autorizada: todos los productos están en inventario activo (no en standby).'
    );
  }

  const [detalles] = await connection.query(
    `SELECT id_producto, cantidad FROM detalle_compra_producto WHERE id_compra = ?`,
    [idNum]
  );

  for (const d of detalles) {
    const cant = Number(d.cantidad) || 0;
    if (cant <= 0) continue;

    const [pStock] = await connection.query(
      `SELECT stock_actual FROM productos WHERE id_producto = ? FOR UPDATE`,
      [d.id_producto]
    );
    const stock = Number(pStock[0]?.stock_actual) || 0;
    if (stock < cant) {
      throw new Error(
        `No se puede anular: el inventario actual (${stock} uds.) del producto #${d.id_producto} es menor que la cantidad de esta compra (${cant}).`
      );
    }

    await aplicarDeltaStockProducto(connection, d.id_producto, -cant);
  }

  const motivo =
    motivoAnulacion != null ? String(motivoAnulacion).trim() : '';
  await connection.query(
    `UPDATE compras SET estado = 'anulada', motivo_anulacion = ? WHERE id_compra = ?`,
    [motivo || null, idNum]
  );
};

/** Marca la compra como recibida/autorizada; deja de poder anularse. */
export const marcarCompraRecibida = async (id_compra) => {
  const idNum = parseInt(id_compra, 10);
  if (!Number.isFinite(idNum)) {
    throw new Error('ID de compra inválido');
  }
  const [r] = await pool.query(
    `UPDATE compras SET estado = 'recibida' WHERE id_compra = ? AND estado = 'registrada'`,
    [idNum]
  );
  if (r.affectedRows === 0) {
    const [c] = await pool.query(`SELECT estado FROM compras WHERE id_compra = ?`, [idNum]);
    if (!c.length) throw new Error('Compra no encontrada');
    throw new Error(
      'Solo se pueden marcar como recibidas las compras en estado «registrada»'
    );
  }
  return obtenerCompraPorId(idNum);
};
