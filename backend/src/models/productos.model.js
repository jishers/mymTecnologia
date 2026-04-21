import pool from '../config/database.js';

export const sincronizarEstadoProductoSegunStock = async (id_producto) => {
  await pool.query(
    `UPDATE productos SET estado = CASE
       WHEN stock_actual <= 0 AND estado = 'activo' THEN 'sin_stock'
       WHEN stock_actual > 0 AND estado = 'sin_stock' THEN 'activo'
       ELSE estado
     END WHERE id_producto = ?`,
    [id_producto]
  );
};

export const aplicarDeltaStockProducto = async (connection, id_producto, delta) => {
  const [beforeRows] = await connection.query(
    `SELECT estado, stock_actual, nombre_producto FROM productos WHERE id_producto = ? FOR UPDATE`,
    [id_producto]
  );
  if (!beforeRows.length) {
    throw new Error(`Producto ${id_producto} no encontrado`);
  }
  const antes = beforeRows[0];
  const antesEstado = String(antes.estado || '');
  const antesStock = Number(antes.stock_actual);
  const nuevoStock = Math.max(0, antesStock + Number(delta));

  let nuevoEstado = antesEstado;
  if (nuevoStock <= 0 && antesEstado === 'activo') {
    nuevoEstado = 'sin_stock';
  } else if (antesEstado === 'sin_stock' && nuevoStock > 0) {
    nuevoEstado = 'activo';
  }

  await connection.query(
    `UPDATE productos SET stock_actual = ?, estado = ? WHERE id_producto = ?`,
    [nuevoStock, nuevoEstado, id_producto]
  );

  const pasoASinStock =
    antesEstado === 'activo' &&
    nuevoEstado === 'sin_stock' &&
    nuevoStock <= 0;

  return {
    pasoASinStock,
    id_producto,
    nombre_producto: antes.nombre_producto
  };
};

export const obtenerProductos = async ({ limit, offset, id_categoria, estado }) => {
  let sql = `SELECT * FROM productos WHERE 1=1`;
  const params = [];

  if (id_categoria) {
    sql += ` AND id_categoria = ?`;
    params.push(id_categoria);
  }

  if (estado) {
    const est = String(estado).toLowerCase();
    if (est === 'activo') {
      sql += ` AND estado = 'activo' AND stock_actual > 0`;
    } else if (est === 'sin_stock') {
      sql += ` AND (estado = 'sin_stock' OR (estado = 'activo' AND stock_actual <= 0))`;
    } else {
      sql += ` AND estado = ?`;
      params.push(estado);
    }
  }

  sql += ` LIMIT ? OFFSET ?`;
  params.push(limit, offset);

  const [rows] = await pool.query(sql, params);
  return rows;
};



export const crearProducto = async (producto) => {
  const {
    id_categoria,
    id_marca,
    nombre_producto,
    descripcion,
    imagen,
    precio_producto_venta,
    costo,
    stock_actual,
    stock_minimo,
    estado: estadoRaw
  } = producto;

  let idMarcaVal = null;
  if (id_marca !== undefined && id_marca !== null && String(id_marca).trim() !== '') {
    idMarcaVal = parseInt(id_marca, 10);
  }

  const costoVal =
    costo != null && costo !== '' && !Number.isNaN(Number(costo))
      ? Number(costo)
      : 0;

  const e = String(estadoRaw || 'activo').toLowerCase();
  const estadoVal =
    e === 'standby' || e === 'inactivo' || e === 'sin_stock' ? e : 'activo';

  const [result] = await pool.query(
    `INSERT INTO productos 
     (id_categoria, id_marca, nombre_producto, descripcion, imagen, precio_producto_venta, costo, stock_actual, stock_minimo, estado)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id_categoria,
      idMarcaVal,
      nombre_producto,
      descripcion ?? null,
      imagen || null,
      precio_producto_venta,
      costoVal,
      stock_actual,
      stock_minimo,
      estadoVal
    ]
  );

  return result;
};

export const actualizarProducto = async (id, producto) => {
  const {
    id_categoria,
    id_marca,
    nombre_producto,
    descripcion,
    imagen,
    precio_producto_venta,
    costo,
    stock_actual,
    stock_minimo,
    estado
  } = producto;

  const updates = [];
  const params = [];

  if (id_categoria !== undefined) {
    updates.push('id_categoria = ?');
    params.push(id_categoria);
  }
  if (id_marca !== undefined) {
    if (id_marca === null || String(id_marca).trim() === '') {
      updates.push('id_marca = NULL');
    } else {
      updates.push('id_marca = ?');
      params.push(parseInt(id_marca, 10));
    }
  }
  if (nombre_producto !== undefined) {
    updates.push('nombre_producto = ?');
    params.push(nombre_producto);
  }
  if (descripcion !== undefined) {
    updates.push('descripcion = ?');
    params.push(descripcion);
  }
  if (imagen !== undefined) {
    updates.push('imagen = ?');
    params.push(imagen);
  }
  if (precio_producto_venta !== undefined) {
    updates.push('precio_producto_venta = ?');
    params.push(precio_producto_venta);
  }
  if (costo !== undefined) {
    updates.push('costo = ?');
    params.push(costo);
  }
  if (stock_actual !== undefined) {
    updates.push('stock_actual = ?');
    params.push(stock_actual);
  }
  if (stock_minimo !== undefined) {
    updates.push('stock_minimo = ?');
    params.push(stock_minimo);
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
    `UPDATE productos SET ${updates.join(', ')} WHERE id_producto = ?`,
    params
  );

  if (result.affectedRows > 0) {
    await sincronizarEstadoProductoSegunStock(id);
  }

  return result;
};

export const eliminarProducto = async (id) => {
  const [result] = await pool.query(
    `UPDATE productos
     SET estado = 'inactivo'
     WHERE id_producto = ?`,
    [id]
  );

  return result;
};

/* si un producto tiene stock no se puede eliminar para esto es la funcion*/
export const productoTieneStock = async (id) => {
  const [rows] = await pool.query(
    `SELECT stock_actual FROM productos WHERE id_producto = ?`,
    [id]
  );

  return rows.length > 0 && rows[0].stock_actual > 0;
};

export const productosConStockBajo = async () => {
  const [rows] = await pool.query(
    `SELECT *
     FROM productos
     WHERE estado = 'activo'
       AND stock_actual > 0
       AND stock_actual <= stock_minimo`
  );

  return rows;
};

export const obtenerEstadisticasInventarioActivos = async () => {
  const [rows] = await pool.query(`
    SELECT
      COUNT(*) AS productos_activos,
      COALESCE(SUM(stock_actual), 0) AS unidades_totales,
      COALESCE(SUM(stock_actual * precio_producto_venta), 0) AS valor_estimado_venta,
      COALESCE(SUM(stock_actual * COALESCE(costo, 0)), 0) AS valor_inventario_costo
    FROM productos
    WHERE estado = 'activo'
  `);
  const row = rows[0];
  return {
    productos_activos: Number(row?.productos_activos) || 0,
    unidades_totales: Number(row?.unidades_totales) || 0,
    valor_estimado_venta: Number(row?.valor_estimado_venta) || 0,
    valor_inventario_costo: Number(row?.valor_inventario_costo) || 0
  };
};

export const obtenerProductosPaginados = async (filtros, limit, offset) => {
  let where = 'WHERE 1=1';
  const valores = [];

  /** Catálogo tienda pública: activos y agotados (sin inactivos/standby) */
  if (filtros.catalogo_tienda) {
    where += ` AND p.estado IN ('activo', 'sin_stock')`;
  } else if (filtros.estado) {
    const est = String(filtros.estado).toLowerCase();
    if (est === 'activo') {
      where += ` AND p.estado = 'activo' AND p.stock_actual > 0`;
    } else if (est === 'sin_stock') {
      where += ` AND (p.estado = 'sin_stock' OR (p.estado = 'activo' AND p.stock_actual <= 0))`;
    } else {
      where += ' AND p.estado = ?';
      valores.push(filtros.estado);
      if (est === 'inactivo' && String(filtros.excluir_inactivos_sin_stock || '') === '1') {
        where += ' AND p.stock_actual > 0';
      }
    }
  }

  if (filtros.id_categoria) {
    where += ' AND p.id_categoria = ?';
    valores.push(filtros.id_categoria);
  }

  if (filtros.id_marca) {
    const idm = parseInt(filtros.id_marca, 10);
    if (Number.isFinite(idm)) {
      where += ' AND p.id_marca = ?';
      valores.push(idm);
    }
  }

  const buscar = filtros.buscar != null ? String(filtros.buscar).trim() : '';
  if (buscar) {
    const term = `%${buscar}%`;
    where +=
      ` AND (p.nombre_producto LIKE ? OR COALESCE(c.nombre_categoria, '') LIKE ?
          OR COALESCE(p.descripcion, '') LIKE ?
          OR CAST(p.id_producto AS CHAR) LIKE ?)`;
    valores.push(term, term, term, term);
  }

  const precioMin = filtros.precio_min;
  if (precioMin !== undefined && precioMin !== null && precioMin !== '') {
    const n = Number(precioMin);
    if (Number.isFinite(n)) {
      where += ' AND p.precio_producto_venta >= ?';
      valores.push(n);
    }
  }

  const precioMax = filtros.precio_max;
  if (precioMax !== undefined && precioMax !== null && precioMax !== '') {
    const n = Number(precioMax);
    if (Number.isFinite(n)) {
      where += ' AND p.precio_producto_venta <= ?';
      valores.push(n);
    }
  }

  const join = `FROM productos p
    LEFT JOIN categorias c ON p.id_categoria = c.id_categoria
    LEFT JOIN marcas m ON p.id_marca = m.id_marca`;

  /* TOTAL DE REGISTROS */
  const [totalRows] = await pool.query(
    `SELECT COUNT(*) AS total ${join} ${where}`,
    valores
  );

  const total = totalRows[0].total;

  /* DATOS PAGINADOS */
  const [rows] = await pool.query(
    `SELECT p.*, c.nombre_categoria, m.nombre_marca
     ${join}
     ${where}
     ORDER BY p.id_producto DESC
     LIMIT ? OFFSET ?`,
    [...valores, limit, offset]
  );

  return {
    total,
    productos: rows
  };
};

export const obtenerProductosStockBajo = async () => {
  const [rows] = await pool.query(`
    SELECT 
      id_producto,
      nombre_producto,
      stock_actual,
      stock_minimo
    FROM productos
    WHERE estado = 'activo'
      AND stock_actual > 0
      AND stock_actual <= stock_minimo
  `);

  return rows;
};

/* LISTAR PRODUCTOS DISPONIBLES */
export const obtenerProductosDisponibles = async () => {
  const [rows] = await pool.query(`
    SELECT 
      p.id_producto,
      p.nombre_producto,
      p.stock_actual,
      p.precio_producto_venta,
      c.nombre_categoria,
      m.nombre_marca
    FROM productos p
    INNER JOIN categorias c ON p.id_categoria = c.id_categoria
    LEFT JOIN marcas m ON p.id_marca = m.id_marca
    WHERE p.estado = 'activo'
      AND p.stock_actual > 0
  `);

  return rows;
};


/* OBTENER PRODUCTOS MÁS VENDIDOS */
export const obtenerProductosMasVendidos = async () => {
  const [rows] = await pool.query(`
    SELECT 
      p.id_producto,
      p.nombre_producto,
      IFNULL(SUM(d.cantidad), 0) AS total_vendido
    FROM productos p
    LEFT JOIN detalle_venta_producto d ON p.id_producto = d.id_producto
    GROUP BY p.id_producto
    ORDER BY total_vendido DESC
  `);

  return rows;
};

export const obtenerVentasProductoAgregadoPorRango = async (desde, hasta) => {
  const [rows] = await pool.query(
    `SELECT
       d.id_producto,
       MAX(p.nombre_producto) AS nombre_producto,
       SUM(d.cantidad) AS unidades_vendidas,
       MAX(p.stock_actual) AS stock_actual,
       SUM(d.subtotal) AS ingreso_ventas,
       SUM(d.cantidad * IFNULL(p.costo, 0)) AS costo_total_estimado
     FROM detalle_venta_producto d
     INNER JOIN ventas v ON v.id_venta = d.id_venta
     INNER JOIN productos p ON p.id_producto = d.id_producto
     WHERE v.estado IN ('Pagado', 'Entregado')
       AND DATE(v.fecha_venta) >= ?
       AND DATE(v.fecha_venta) <= ?
     GROUP BY d.id_producto`,
    [desde, hasta]
  );
  return rows;
};


/* OBTENER PRODUCTO ACTIVO POR ID */
export const obtenerProductoActivoPorId = async (id_producto) => {
  const [rows] = await pool.query(
    `SELECT * 
     FROM productos 
     WHERE id_producto = ? 
       AND estado = 'activo'`,
    [id_producto]
  );

  return rows[0];
};

export const obtenerProductoParaCompraPorId = async (id_producto) => {
  const [rows] = await pool.query(
    `SELECT *
     FROM productos
     WHERE id_producto = ?
       AND estado IN ('activo', 'sin_stock', 'standby')`,
    [id_producto]
  );
  return rows[0];
};

export const obtenerProductoPorId = async (id_producto) => {
  const [rows] = await pool.query(
    `SELECT p.*, c.nombre_categoria, m.nombre_marca
     FROM productos p
     LEFT JOIN categorias c ON p.id_categoria = c.id_categoria
     LEFT JOIN marcas m ON p.id_marca = m.id_marca
     WHERE p.id_producto = ?`,
    [id_producto]
  );
  return rows[0];
};
