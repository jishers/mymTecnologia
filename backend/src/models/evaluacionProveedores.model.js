import pool from '../config/database.js';

/**
 * Líneas de compra registradas en el rango (para evaluación proveedor–producto).
 * @param {string} desde
 * @param {string} hasta
 * @param {number|null} idProducto - Si se indica, solo líneas de ese producto.
 */
export async function obtenerLineasCompraProveedorProducto(
  desde,
  hasta,
  idProducto = null
) {
  /* Solo columnas usadas por la evaluación (evita error si falta precio_lista_con_iva en BD antigua). */
  let sql = `
    SELECT
       c.id_compra,
       DATE(c.fecha_compra) AS fecha_compra,
       c.id_proveedor,
       p.nombre_proveedor,
       p.tiempo_entrega_dias,
       d.id_producto,
       pr.nombre_producto,
       d.cantidad,
       d.descuento_pct,
       d.subtotal
     FROM detalle_compra_producto d
     INNER JOIN compras c ON c.id_compra = d.id_compra
     INNER JOIN proveedores p ON p.id_proveedor = c.id_proveedor
     INNER JOIN productos pr ON pr.id_producto = d.id_producto
     WHERE c.estado = 'registrada'
       AND DATE(c.fecha_compra) >= ?
       AND DATE(c.fecha_compra) <= ?`;
  const params = [desde, hasta];
  if (idProducto != null && Number.isFinite(Number(idProducto))) {
    sql += ' AND d.id_producto = ?';
    params.push(Number(idProducto));
  }
  sql += `
     ORDER BY c.fecha_compra ASC, c.id_compra ASC, d.id_detalle_compra_producto ASC`;
  const [rows] = await pool.query(sql, params);
  return rows;
}

export async function obtenerNombreProductoPorId(id_producto) {
  const [rows] = await pool.query(
    'SELECT nombre_producto FROM productos WHERE id_producto = ? LIMIT 1',
    [id_producto]
  );
  return rows[0]?.nombre_producto ?? null;
}
