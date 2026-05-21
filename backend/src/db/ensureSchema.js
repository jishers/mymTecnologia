import sequelize from '../config/sequelize.js';
import pool from '../config/database.js';
import {
  MODULOS_ASIGNABLES,
  MODULOS_VISTA_CLIENTE
} from '../utils/modulosNav.js';

export async function ensureModulosPermitidosColumn() {
  const [rows] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'usuarios'
      AND COLUMN_NAME = 'modulos_permitidos'
  `);
  const cnt = Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0);
  if (cnt > 0) return;

  await sequelize.query(`
    ALTER TABLE usuarios
    ADD COLUMN modulos_permitidos JSON NULL
    COMMENT 'Legado: módulos por usuario; preferir roles.modulos_menu'
  `);
  console.log('[BD] Columna usuarios.modulos_permitidos creada automáticamente.');
}

export async function ensureRolesModulosMenuColumn() {
  const [rows] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'roles'
      AND COLUMN_NAME = 'modulos_menu'
  `);
  const cnt = Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0);
  if (cnt > 0) return;

  await sequelize.query(`
    ALTER TABLE roles
    ADD COLUMN modulos_menu JSON NULL
    COMMENT 'Módulos del menú lateral para este rol'
  `);
  console.log('[BD] Columna roles.modulos_menu creada automáticamente.');
}

export async function seedRoleModulosMenuDefaults() {
  const [roles] = await sequelize.query(
    `SELECT id_rol, nombre_rol, modulos_menu FROM roles`
  );
  for (const r of roles) {
    if (r.modulos_menu != null) continue;
    const nombre = r.nombre_rol;
    if (nombre === 'Administrador') continue;
    let json;
    if (nombre === 'Cliente') {
      json = JSON.stringify(MODULOS_VISTA_CLIENTE);
    } else {
      json = JSON.stringify(MODULOS_ASIGNABLES);
    }
    await sequelize.query(`UPDATE roles SET modulos_menu = :m WHERE id_rol = :id`, {
      replacements: { m: json, id: r.id_rol }
    });
  }
}

export async function ensureClientesCiudadColumn() {
  const [rows] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'clientes'
      AND COLUMN_NAME = 'ciudad'
  `);
  const cnt = Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0);
  if (cnt > 0) return;

  await sequelize.query(`
    ALTER TABLE clientes
    ADD COLUMN ciudad VARCHAR(100) NULL
    COMMENT 'Ciudad del cliente (facturación / datos de contacto)'
    AFTER direccion
  `);
  console.log('[BD] Columna clientes.ciudad creada automáticamente.');
}

export async function ensureVentasIdVendedorColumn() {
  const [col] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'ventas'
      AND COLUMN_NAME = 'id_vendedor'
  `);
  if (Number(col[0]?.cnt ?? col[0]?.CNT ?? 0) > 0) {
    return;
  }

  await sequelize.query(`
    ALTER TABLE ventas
    ADD COLUMN id_vendedor INT NULL
    COMMENT 'Usuario que registró la venta'
    AFTER id_cliente
  `);
  console.log('[BD] Columna ventas.id_vendedor creada automáticamente.');

  const [fk] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = 'ventas'
      AND CONSTRAINT_NAME = 'fk_ventas_vendedor'
  `);
  if (Number(fk[0]?.cnt ?? fk[0]?.CNT ?? 0) > 0) return;

  try {
    await sequelize.query(`
      ALTER TABLE ventas
      ADD CONSTRAINT fk_ventas_vendedor
      FOREIGN KEY (id_vendedor) REFERENCES usuarios(id_usuario)
      ON DELETE SET NULL
    `);
    console.log('[BD] FK ventas.id_vendedor → usuarios aplicada.');
  } catch (e) {
    console.warn('[BD] No se pudo crear FK fk_ventas_vendedor:', e.message);
  }
}

export async function ensureUsuariosIdUsuarioCreadorColumn() {
  const [rows] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'usuarios'
      AND COLUMN_NAME = 'id_usuario_creador'
  `);
  if (Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0) > 0) return;

  await sequelize.query(`
    ALTER TABLE usuarios
    ADD COLUMN id_usuario_creador INT NULL
    COMMENT 'Usuario interno que dio de alta esta cuenta (flujo verificación por correo)'
    AFTER id_rol
  `);
  try {
    await sequelize.query(`
      ALTER TABLE usuarios
      ADD CONSTRAINT fk_usuarios_creado_por
      FOREIGN KEY (id_usuario_creador) REFERENCES usuarios(id_usuario)
      ON DELETE SET NULL ON UPDATE CASCADE
    `);
  } catch (e) {
    console.warn('[BD] FK fk_usuarios_creado_por:', e.message);
  }
  console.log('[BD] Columna usuarios.id_usuario_creador creada automáticamente.');
}

export async function ensureUsuariosCorreoVerificadoColumn() {
  const [rows] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'usuarios'
      AND COLUMN_NAME = 'correo_verificado'
  `);
  if (Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0) > 0) return;

  await sequelize.query(`
    ALTER TABLE usuarios
    ADD COLUMN correo_verificado TINYINT NOT NULL DEFAULT 0
    COMMENT '1 = correo confirmado; permite solicitud recuperación clave'
    AFTER correo_usuario
  `);
  await sequelize.query(`
    UPDATE usuarios SET correo_verificado = 1 WHERE correo_verificado = 0
  `);
  console.log('[BD] Columna usuarios.correo_verificado creada; cuentas existentes marcadas como verificadas.');
}

export async function ensureSolicitudesRecuperacionTable() {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS solicitudes_recuperacion_clave (
      id_solicitud INT AUTO_INCREMENT PRIMARY KEY,
      id_usuario INT NOT NULL,
      estado ENUM('pendiente','atendida') NOT NULL DEFAULT 'pendiente',
      fecha_solicitud DATETIME DEFAULT CURRENT_TIMESTAMP,
      fecha_atencion DATETIME NULL,
      id_admin_atendio INT NULL,
      CONSTRAINT fk_solrec_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT fk_solrec_admin FOREIGN KEY (id_admin_atendio) REFERENCES usuarios(id_usuario)
        ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

export async function ensureCodigosRecuperacionContrasenaTable() {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS codigos_recuperacion_contrasena (
      id_codigo INT AUTO_INCREMENT PRIMARY KEY,
      id_usuario INT NOT NULL,
      codigo CHAR(6) NOT NULL,
      expira_en DATETIME NOT NULL,
      usado TINYINT NOT NULL DEFAULT 0,
      creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_codrec_usuario_usado (id_usuario, usado),
      CONSTRAINT fk_codrec_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

export async function ensurePendientesAltaUsuarioTable() {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS pendientes_alta_usuario (
      id_pendiente INT AUTO_INCREMENT PRIMARY KEY,
      correo_usuario VARCHAR(300) NOT NULL,
      codigo CHAR(6) NOT NULL,
      expira_en DATETIME NOT NULL,
      usado TINYINT NOT NULL DEFAULT 0,
      id_admin_solicito INT NOT NULL,
      payload_json JSON NOT NULL,
      creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_pendalta_correo (correo_usuario, usado),
      CONSTRAINT fk_pendalta_admin FOREIGN KEY (id_admin_solicito) REFERENCES usuarios(id_usuario)
        ON DELETE CASCADE ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

/** Elimina columna legada codigo_producto si aún existe (se usa solo id_producto). */
export async function ensureDetalleCompraPrecioListaDescuentoColumns() {
  const [lista] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'detalle_compra_producto'
      AND COLUMN_NAME = 'precio_lista_con_iva'
  `);
  if (Number(lista[0]?.cnt ?? lista[0]?.CNT ?? 0) === 0) {
    await sequelize.query(`
      ALTER TABLE detalle_compra_producto
      ADD COLUMN precio_lista_con_iva DECIMAL(10,2) NULL
        COMMENT 'Precio unitario con IVA antes del descuento (referencia factura)'
        AFTER precio_unitario
    `);
    console.log('[BD] Columna detalle_compra_producto.precio_lista_con_iva añadida.');
  }

  const [desc] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'detalle_compra_producto'
      AND COLUMN_NAME = 'descuento_pct'
  `);
  if (Number(desc[0]?.cnt ?? desc[0]?.CNT ?? 0) === 0) {
    await sequelize.query(`
      ALTER TABLE detalle_compra_producto
      ADD COLUMN descuento_pct DECIMAL(5,2) NOT NULL DEFAULT 0
        COMMENT 'Descuento % sobre el precio con IVA'
        AFTER precio_lista_con_iva
    `);
    console.log('[BD] Columna detalle_compra_producto.descuento_pct añadida.');
  }
}

export async function ensureDetalleCompraRecepcionColumns() {
  const [recibida] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'detalle_compra_producto'
      AND COLUMN_NAME = 'cantidad_recibida'
  `);
  if (Number(recibida[0]?.cnt ?? recibida[0]?.CNT ?? 0) === 0) {
    await sequelize.query(`
      ALTER TABLE detalle_compra_producto
      ADD COLUMN cantidad_recibida INT NULL
        COMMENT 'Cantidad realmente recibida; si es NULL se usa la cantidad pedida original'
        AFTER cantidad
    `);
    console.log('[BD] Columna detalle_compra_producto.cantidad_recibida añadida.');
  }

  const [obs] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'detalle_compra_producto'
      AND COLUMN_NAME = 'observacion_recibida'
  `);
  if (Number(obs[0]?.cnt ?? obs[0]?.CNT ?? 0) === 0) {
    await sequelize.query(`
      ALTER TABLE detalle_compra_producto
      ADD COLUMN observacion_recibida TEXT NULL
        COMMENT 'Observación en la recepción / diferencias de cantidad'
        AFTER descuento_pct
    `);
    console.log('[BD] Columna detalle_compra_producto.observacion_recibida añadida.');
  }
}

export async function ensureDetalleVentaDescuentoPctColumn() {
  const [rows] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'detalle_venta_producto'
      AND COLUMN_NAME = 'descuento_pct'
  `);
  if (Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0) > 0) return;

  await sequelize.query(`
    ALTER TABLE detalle_venta_producto
    ADD COLUMN descuento_pct DECIMAL(5,2) NOT NULL DEFAULT 0
      COMMENT 'Descuento % sobre precio de lista (trazabilidad; no se imprime en factura)'
      AFTER precio_unitario
  `);
  console.log('[BD] Columna detalle_venta_producto.descuento_pct añadida.');
}

export async function ensureDropCodigoProductoColumn() {
  const [rows] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'productos'
      AND COLUMN_NAME = 'codigo_producto'
  `);
  if (Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0) === 0) return;

  await sequelize.query(`ALTER TABLE productos DROP COLUMN codigo_producto`);
  console.log('[BD] Columna productos.codigo_producto eliminada (sustituida por id_producto).');
}

export async function ensureComprasMotivoAnulacionColumn() {
  try {
    const [rows] = await sequelize.query(`
      SELECT COUNT(*) AS cnt
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'compras'
        AND COLUMN_NAME = 'motivo_anulacion'
    `);
    if (Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0) > 0) return;

    await sequelize.query(`
      ALTER TABLE compras
      ADD COLUMN motivo_anulacion TEXT NULL
        COMMENT 'Motivo u observación al anular la compra (auditoría)'
        AFTER estado
    `);
    console.log('[BD] Columna compras.motivo_anulacion creada.');
  } catch (e) {
    console.warn('[BD] ensureComprasMotivoAnulacionColumn:', e.message);
  }
}

/** compras.estado debe incluir «recibida» (compra autorizada / inventario). */
export async function ensureComprasEstadoRecibidaEnum() {
  try {
    if (!(await tableExists('compras'))) return;
    const [rows] = await sequelize.query(`
      SELECT COLUMN_TYPE
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'compras'
        AND COLUMN_NAME = 'estado'
    `);
    const ct = String(rows[0]?.COLUMN_TYPE || '');
    if (ct.includes('recibida')) return;

    await sequelize.query(`
      ALTER TABLE compras
      MODIFY COLUMN estado ENUM('registrada','recibida','anulada') NOT NULL DEFAULT 'registrada'
    `);
    console.log('[BD] compras.estado: valor recibida añadido al ENUM.');
  } catch (e) {
    console.warn('[BD] ensureComprasEstadoRecibidaEnum:', e.message);
  }
}

export async function ensureProductosEstadoStandbyEnum() {
  try {
    const [rows] = await sequelize.query(`
      SELECT COLUMN_TYPE
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'productos'
        AND COLUMN_NAME = 'estado'
    `);
    const ct = String(rows[0]?.COLUMN_TYPE || '');
    if (ct.includes('standby')) return;

    await sequelize.query(`
      ALTER TABLE productos
      MODIFY COLUMN estado ENUM('activo','inactivo','sin_stock','standby') DEFAULT 'activo'
    `);
    console.log('[BD] productos.estado: valor standby añadido al ENUM.');
  } catch (e) {
    console.warn('[BD] ensureProductosEstadoStandbyEnum:', e.message);
  }
}

export async function sincronizarEstadosProductosInventario() {
  try {
    await sequelize.query(
      `UPDATE productos SET estado = 'sin_stock'
       WHERE estado = 'activo' AND stock_actual <= 0`
    );
    await sequelize.query(
      `UPDATE productos SET estado = 'activo'
       WHERE estado = 'sin_stock' AND stock_actual > 0`
    );
  } catch (e) {
    console.warn('[BD] sincronizarEstadosProductosInventario:', e.message);
  }
}

export async function ensureDetalleVentaGarantiaDiasColumn() {
  const [rows] = await sequelize.query(`
    SELECT COUNT(*) AS cnt
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'detalle_venta_producto'
      AND COLUMN_NAME = 'garantia_dias'
  `);
  if (Number(rows[0]?.cnt ?? rows[0]?.CNT ?? 0) > 0) return;

  await sequelize.query(`
    ALTER TABLE detalle_venta_producto
    ADD COLUMN garantia_dias INT NULL
      COMMENT 'Días de garantía por línea; NULL o 0 = sin cobertura'
      AFTER descuento_pct
  `);
  console.log('[BD] Columna detalle_venta_producto.garantia_dias añadida.');
}

export async function ensureGarantiasCasosTable() {
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS garantias_casos (
      id_garantia_caso INT AUTO_INCREMENT PRIMARY KEY,
      id_venta INT NOT NULL,
      id_detalle_venta_producto INT NOT NULL,
      id_producto INT NOT NULL,
      cantidad INT NOT NULL DEFAULT 1,
      id_proveedor_trazado INT NULL,
      id_compra_trazada INT NULL,
      tipo_informe ENUM('fallo_producto','mal_uso') NOT NULL,
      observacion TEXT NOT NULL,
      id_producto_reemplazo INT NULL,
      cantidad_reemplazo INT NULL,
      id_usuario INT NULL,
      fecha_registro DATETIME DEFAULT CURRENT_TIMESTAMP,
      KEY idx_gar_venta (id_venta),
      KEY idx_gar_detalle (id_detalle_venta_producto),
      CONSTRAINT fk_gar_venta FOREIGN KEY (id_venta) REFERENCES ventas(id_venta)
        ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT fk_gar_detalle FOREIGN KEY (id_detalle_venta_producto)
        REFERENCES detalle_venta_producto(id_detalle_venta_producto)
        ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT fk_gar_producto FOREIGN KEY (id_producto) REFERENCES productos(id_producto)
        ON DELETE RESTRICT ON UPDATE CASCADE,
      CONSTRAINT fk_gar_prov FOREIGN KEY (id_proveedor_trazado) REFERENCES proveedores(id_proveedor)
        ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_gar_compra FOREIGN KEY (id_compra_trazada) REFERENCES compras(id_compra)
        ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_gar_reemplazo FOREIGN KEY (id_producto_reemplazo) REFERENCES productos(id_producto)
        ON DELETE SET NULL ON UPDATE CASCADE,
      CONSTRAINT fk_gar_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
        ON DELETE SET NULL ON UPDATE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      COMMENT='Reclamos de garantía por línea de venta'
  `);
}

/**
 * Garantiza que id_venta e id_producto en garantias_casos no contradigan
 * id_detalle_venta_producto (reduce “circuitos” lógicos sin quitar FK).
 */
export async function ensureGarantiasCasosCoherenceTriggers() {
  try {
    const [tables] = await sequelize.query(`
      SELECT COUNT(*) AS c FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'garantias_casos'
    `);
    const c = Number(tables[0]?.c ?? tables[0]?.C ?? 0);
    if (c === 0) return;

    const conn = await pool.getConnection();
    try {
      await conn.query('DROP TRIGGER IF EXISTS trg_garantias_bi_coherencia_detalle');
      await conn.query('DROP TRIGGER IF EXISTS trg_garantias_bu_coherencia_detalle');
      await conn.query(`
CREATE TRIGGER trg_garantias_bi_coherencia_detalle
BEFORE INSERT ON garantias_casos
FOR EACH ROW
BEGIN
  DECLARE v_venta INT DEFAULT NULL;
  DECLARE v_prod INT DEFAULT NULL;
  SELECT d.id_venta, d.id_producto INTO v_venta, v_prod
  FROM detalle_venta_producto d
  WHERE d.id_detalle_venta_producto = NEW.id_detalle_venta_producto;
  IF v_venta IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'detalle_venta_producto inexistente';
  END IF;
  IF NEW.id_venta <> v_venta OR NEW.id_producto <> v_prod THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'id_venta e id_producto deben coincidir con detalle_venta_producto';
  END IF;
END`);
      await conn.query(`
CREATE TRIGGER trg_garantias_bu_coherencia_detalle
BEFORE UPDATE ON garantias_casos
FOR EACH ROW
BEGIN
  DECLARE v_venta INT DEFAULT NULL;
  DECLARE v_prod INT DEFAULT NULL;
  SELECT d.id_venta, d.id_producto INTO v_venta, v_prod
  FROM detalle_venta_producto d
  WHERE d.id_detalle_venta_producto = NEW.id_detalle_venta_producto;
  IF v_venta IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'detalle_venta_producto inexistente';
  END IF;
  IF NEW.id_venta <> v_venta OR NEW.id_producto <> v_prod THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'id_venta e id_producto deben coincidir con detalle_venta_producto';
  END IF;
END`);
      console.log('[BD] Triggers garantias_casos coherencia detalle aplicados.');
    } finally {
      conn.release();
    }
  } catch (e) {
    console.warn('[BD] ensureGarantiasCasosCoherenceTriggers:', e.message);
  }
}

async function tableExists(name) {
  const [rows] = await sequelize.query(
    `
    SELECT COUNT(*) AS c FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :n
  `,
    { replacements: { n: name } }
  );
  return Number(rows[0]?.c ?? rows[0]?.C ?? 0) > 0;
}

async function indexExists(table, indexName) {
  const [rows] = await sequelize.query(
    `
    SELECT COUNT(*) AS c FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND INDEX_NAME = :i
  `,
    { replacements: { t: table, i: indexName } }
  );
  return Number(rows[0]?.c ?? rows[0]?.C ?? 0) > 0;
}

async function checkConstraintExists(table, name) {
  const [rows] = await sequelize.query(
    `
    SELECT COUNT(*) AS c FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE()
      AND TABLE_NAME = :t
      AND CONSTRAINT_NAME = :n
      AND CONSTRAINT_TYPE = 'CHECK'
  `,
    { replacements: { t: table, n: name } }
  );
  return Number(rows[0]?.c ?? rows[0]?.C ?? 0) > 0;
}

/** Alinea cabeceras con SUM de líneas y facturas Emitidas con ventas (antes de CHECK/FK estrictos). */
export async function sincronizarTotalesDesdeDetalles() {
  if (!(await tableExists('ventas')) || !(await tableExists('detalle_venta_producto'))) return;

  await sequelize.query(`
    UPDATE ventas v
    LEFT JOIN (
      SELECT id_venta, COALESCE(SUM(subtotal), 0) AS s
      FROM detalle_venta_producto
      GROUP BY id_venta
    ) ag ON ag.id_venta = v.id_venta
    SET v.total = COALESCE(ag.s, 0)
  `);

  if (await tableExists('facturas')) {
    await sequelize.query(`
      UPDATE facturas f
      INNER JOIN ventas v ON v.id_venta = f.id_venta
      SET f.total = v.total
      WHERE f.estado = 'Emitida'
    `);
  }

  if (await tableExists('compras') && await tableExists('detalle_compra_producto')) {
    await sequelize.query(`
      UPDATE compras c
      LEFT JOIN (
        SELECT id_compra, COALESCE(SUM(subtotal), 0) AS s
        FROM detalle_compra_producto
        GROUP BY id_compra
      ) ag ON ag.id_compra = c.id_compra
      SET c.total_compra = COALESCE(ag.s, 0)
    `);
  }
}

async function ensureIndexIfMissing(table, indexName, ddl) {
  if (await indexExists(table, indexName)) return;
  try {
    await sequelize.query(ddl);
    console.log(`[BD] Índice ${table}.${indexName} creado.`);
  } catch (e) {
    console.warn(`[BD] Índice ${table}.${indexName}:`, e.message);
  }
}

async function ensureCheckIfMissing(table, constraintName, expression) {
  if (await checkConstraintExists(table, constraintName)) return;
  try {
    await sequelize.query(
      `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${constraintName}\` CHECK (${expression})`
    );
    console.log(`[BD] CHECK ${table}.${constraintName} aplicado.`);
  } catch (e) {
    console.warn(`[BD] CHECK ${table}.${constraintName}:`, e.message);
  }
}

/** Pasa stocks/montos negativos a valores válidos antes de CHECK (datos legados). */
async function sanitizarDatosParaChecks() {
  try {
    if (await tableExists('productos')) {
      await sequelize.query(
        `UPDATE productos SET stock_actual = 0 WHERE stock_actual < 0`
      );
      await sequelize.query(
        `UPDATE productos SET stock_minimo = 0 WHERE stock_minimo < 0`
      );
      await sequelize.query(
        `UPDATE productos SET precio_producto_venta = 0 WHERE precio_producto_venta < 0`
      );
      await sequelize.query(`UPDATE productos SET costo = 0 WHERE costo < 0`);
    }
    if (await tableExists('ventas')) {
      await sequelize.query(
        `UPDATE ventas SET total = 0 WHERE total IS NOT NULL AND total < 0`
      );
    }
    if (await tableExists('compras')) {
      await sequelize.query(
        `UPDATE compras SET total_compra = 0 WHERE total_compra < 0`
      );
    }
    if (await tableExists('facturas')) {
      await sequelize.query(`UPDATE facturas SET total = 0 WHERE total < 0`);
    }
    if (await tableExists('detalle_venta_producto')) {
      await sequelize.query(
        `UPDATE detalle_venta_producto SET cantidad = 1 WHERE cantidad < 1`
      );
    }
    if (await tableExists('detalle_compra_producto')) {
      await sequelize.query(
        `UPDATE detalle_compra_producto SET cantidad = 1 WHERE cantidad < 1`
      );
    }
  } catch (e) {
    console.warn('[BD] sanitizarDatosParaChecks:', e.message);
  }
}

async function ensureFkDetalleVentaRestrictIfNeeded() {
  try {
    const [rows] = await sequelize.query(`
      SELECT rc.CONSTRAINT_NAME, rc.DELETE_RULE
      FROM information_schema.REFERENTIAL_CONSTRAINTS rc
      INNER JOIN information_schema.KEY_COLUMN_USAGE kcu
        ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA
        AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
        AND rc.TABLE_NAME = kcu.TABLE_NAME
      WHERE rc.CONSTRAINT_SCHEMA = DATABASE()
        AND kcu.TABLE_NAME = 'detalle_venta_producto'
        AND kcu.REFERENCED_TABLE_NAME = 'ventas'
        AND kcu.COLUMN_NAME = 'id_venta'
    `);
    const fk = rows[0];
    if (!fk || String(fk.DELETE_RULE).toUpperCase() === 'RESTRICT') return;
    const name = fk.CONSTRAINT_NAME;
    await sequelize.query(
      `ALTER TABLE detalle_venta_producto DROP FOREIGN KEY \`${name}\``
    );
    await sequelize.query(`
      ALTER TABLE detalle_venta_producto
      ADD CONSTRAINT fk_detalleventa_venta FOREIGN KEY (id_venta) REFERENCES ventas(id_venta)
        ON DELETE RESTRICT ON UPDATE CASCADE
    `);
    console.log('[BD] FK detalle_venta_producto → ventas: ON DELETE RESTRICT.');
  } catch (e) {
    console.warn('[BD] ensureFkDetalleVentaRestrictIfNeeded:', e.message);
  }
}

async function ensureFkFacturasVentaRestrictIfNeeded() {
  try {
    const [rows] = await sequelize.query(`
      SELECT rc.CONSTRAINT_NAME, rc.DELETE_RULE
      FROM information_schema.REFERENTIAL_CONSTRAINTS rc
      INNER JOIN information_schema.KEY_COLUMN_USAGE kcu
        ON rc.CONSTRAINT_SCHEMA = kcu.CONSTRAINT_SCHEMA
        AND rc.CONSTRAINT_NAME = kcu.CONSTRAINT_NAME
        AND rc.TABLE_NAME = kcu.TABLE_NAME
      WHERE rc.CONSTRAINT_SCHEMA = DATABASE()
        AND kcu.TABLE_NAME = 'facturas'
        AND kcu.REFERENCED_TABLE_NAME = 'ventas'
        AND kcu.COLUMN_NAME = 'id_venta'
    `);
    const fk = rows[0];
    if (!fk || String(fk.DELETE_RULE).toUpperCase() === 'RESTRICT') return;
    const name = fk.CONSTRAINT_NAME;
    await sequelize.query(`ALTER TABLE facturas DROP FOREIGN KEY \`${name}\``);
    await sequelize.query(`
      ALTER TABLE facturas
      ADD CONSTRAINT fk_facturas_venta FOREIGN KEY (id_venta) REFERENCES ventas(id_venta)
        ON DELETE RESTRICT ON UPDATE CASCADE
    `);
    console.log('[BD] FK facturas → ventas: ON DELETE RESTRICT.');
  } catch (e) {
    console.warn('[BD] ensureFkFacturasVentaRestrictIfNeeded:', e.message);
  }
}

export async function ensureTriggersTotalesDesdeDetalle() {
  if (!(await tableExists('detalle_venta_producto')) || !(await tableExists('ventas'))) return;

  const conn = await pool.getConnection();
  try {
    const drops = [
      'trg_dvp_ai_recalc_venta_total',
      'trg_dvp_au_recalc_venta_total',
      'trg_dvp_ad_recalc_venta_total',
      'trg_dcp_ai_recalc_compra_total',
      'trg_dcp_au_recalc_compra_total',
      'trg_dcp_ad_recalc_compra_total'
    ];
    for (const t of drops) {
      await conn.query(`DROP TRIGGER IF EXISTS ${t}`);
    }

    await conn.query(`
CREATE TRIGGER trg_dvp_ai_recalc_venta_total
AFTER INSERT ON detalle_venta_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(10,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_venta_producto WHERE id_venta = NEW.id_venta;
  UPDATE ventas SET total = t WHERE id_venta = NEW.id_venta;
  UPDATE facturas SET total = t WHERE id_venta = NEW.id_venta AND estado = 'Emitida';
END`);

    await conn.query(`
CREATE TRIGGER trg_dvp_au_recalc_venta_total
AFTER UPDATE ON detalle_venta_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(10,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_venta_producto WHERE id_venta = NEW.id_venta;
  UPDATE ventas SET total = t WHERE id_venta = NEW.id_venta;
  UPDATE facturas SET total = t WHERE id_venta = NEW.id_venta AND estado = 'Emitida';
  IF OLD.id_venta <> NEW.id_venta THEN
    SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_venta_producto WHERE id_venta = OLD.id_venta;
    UPDATE ventas SET total = t WHERE id_venta = OLD.id_venta;
    UPDATE facturas SET total = t WHERE id_venta = OLD.id_venta AND estado = 'Emitida';
  END IF;
END`);

    await conn.query(`
CREATE TRIGGER trg_dvp_ad_recalc_venta_total
AFTER DELETE ON detalle_venta_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(10,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_venta_producto WHERE id_venta = OLD.id_venta;
  UPDATE ventas SET total = t WHERE id_venta = OLD.id_venta;
  UPDATE facturas SET total = t WHERE id_venta = OLD.id_venta AND estado = 'Emitida';
END`);

    if (await tableExists('detalle_compra_producto') && (await tableExists('compras'))) {
      await conn.query(`
CREATE TRIGGER trg_dcp_ai_recalc_compra_total
AFTER INSERT ON detalle_compra_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(12,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_compra_producto WHERE id_compra = NEW.id_compra;
  UPDATE compras SET total_compra = t WHERE id_compra = NEW.id_compra;
END`);

      await conn.query(`
CREATE TRIGGER trg_dcp_au_recalc_compra_total
AFTER UPDATE ON detalle_compra_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(12,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_compra_producto WHERE id_compra = NEW.id_compra;
  UPDATE compras SET total_compra = t WHERE id_compra = NEW.id_compra;
  IF OLD.id_compra <> NEW.id_compra THEN
    SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_compra_producto WHERE id_compra = OLD.id_compra;
    UPDATE compras SET total_compra = t WHERE id_compra = OLD.id_compra;
  END IF;
END`);

      await conn.query(`
CREATE TRIGGER trg_dcp_ad_recalc_compra_total
AFTER DELETE ON detalle_compra_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(12,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_compra_producto WHERE id_compra = OLD.id_compra;
  UPDATE compras SET total_compra = t WHERE id_compra = OLD.id_compra;
END`);
    }

    console.log('[BD] Triggers recálculo totales venta/compra/facturas Emitida aplicados.');
  } catch (e) {
    console.warn('[BD] ensureTriggersTotalesDesdeDetalle:', e.message);
  } finally {
    conn.release();
  }
}

/**
 * Índices, CHECK, FK RESTRICT y triggers de totales para instalaciones ya desplegadas.
 * Idempotente: solo añade lo que falta.
 */
export async function ensureMejorasIntegridadBd() {
  try {
    await sincronizarTotalesDesdeDetalles();
    await sanitizarDatosParaChecks();

    await ensureIndexIfMissing(
      'productos',
      'idx_productos_estado',
      'ALTER TABLE productos ADD INDEX idx_productos_estado (estado)'
    );
    await ensureIndexIfMissing(
      'productos',
      'idx_productos_categoria',
      'ALTER TABLE productos ADD INDEX idx_productos_categoria (id_categoria)'
    );
    await ensureIndexIfMissing(
      'productos',
      'idx_productos_marca',
      'ALTER TABLE productos ADD INDEX idx_productos_marca (id_marca)'
    );
    await ensureIndexIfMissing(
      'productos',
      'idx_productos_estado_cat',
      'ALTER TABLE productos ADD INDEX idx_productos_estado_cat (estado, id_categoria)'
    );
    await ensureIndexIfMissing(
      'compras',
      'idx_compras_fecha',
      'ALTER TABLE compras ADD INDEX idx_compras_fecha (fecha_compra)'
    );
    await ensureIndexIfMissing(
      'compras',
      'idx_compras_prov_fecha',
      'ALTER TABLE compras ADD INDEX idx_compras_prov_fecha (id_proveedor, fecha_compra)'
    );
    await ensureIndexIfMissing(
      'compras',
      'idx_compras_estado',
      'ALTER TABLE compras ADD INDEX idx_compras_estado (estado)'
    );
    await ensureIndexIfMissing(
      'ventas',
      'idx_ventas_fecha',
      'ALTER TABLE ventas ADD INDEX idx_ventas_fecha (fecha_venta)'
    );
    await ensureIndexIfMissing(
      'ventas',
      'idx_ventas_estado_fecha',
      'ALTER TABLE ventas ADD INDEX idx_ventas_estado_fecha (estado, fecha_venta)'
    );
    await ensureIndexIfMissing(
      'operacion_datos',
      'idx_opdat_fecha',
      'ALTER TABLE operacion_datos ADD INDEX idx_opdat_fecha (fecha_operacion)'
    );
    await ensureIndexIfMissing(
      'operacion_datos',
      'idx_opdat_usuario_fecha',
      'ALTER TABLE operacion_datos ADD INDEX idx_opdat_usuario_fecha (id_usuario, fecha_operacion)'
    );
    await ensureIndexIfMissing(
      'facturas',
      'idx_facturas_fecha',
      'ALTER TABLE facturas ADD INDEX idx_facturas_fecha (fecha_emision)'
    );
    await ensureIndexIfMissing(
      'detalle_venta_producto',
      'idx_dvp_producto',
      'ALTER TABLE detalle_venta_producto ADD INDEX idx_dvp_producto (id_producto)'
    );
    await ensureIndexIfMissing(
      'detalle_compra_producto',
      'idx_dcp_producto',
      'ALTER TABLE detalle_compra_producto ADD INDEX idx_dcp_producto (id_producto)'
    );

    await ensureCheckIfMissing(
      'productos',
      'chk_productos_stock_nonneg',
      'stock_actual >= 0 AND stock_minimo >= 0'
    );
    await ensureCheckIfMissing(
      'productos',
      'chk_productos_precio_nonneg',
      'precio_producto_venta >= 0 AND costo >= 0'
    );
    await ensureCheckIfMissing('compras', 'chk_compras_total_nonneg', 'total_compra >= 0');
    await ensureCheckIfMissing(
      'ventas',
      'chk_ventas_total_nonneg',
      'total IS NULL OR total >= 0'
    );
    await ensureCheckIfMissing('facturas', 'chk_facturas_total_nonneg', 'total >= 0');
    if (await tableExists('detalle_compra_producto')) {
      await ensureCheckIfMissing('detalle_compra_producto', 'chk_dcp_cantidad_pos', 'cantidad > 0');
    }
    if (await tableExists('detalle_venta_producto')) {
      await ensureCheckIfMissing('detalle_venta_producto', 'chk_dvp_cantidad_pos', 'cantidad > 0');
    }

    await ensureFkDetalleVentaRestrictIfNeeded();
    await ensureFkFacturasVentaRestrictIfNeeded();
    await ensureTriggersTotalesDesdeDetalle();
  } catch (e) {
    console.warn('[BD] ensureMejorasIntegridadBd:', e.message);
  }
}

export async function ensureDatabaseSchema() {
  try {
    await sequelize.authenticate();
    await ensureModulosPermitidosColumn();
    await ensureRolesModulosMenuColumn();
    await ensureClientesCiudadColumn();
    await ensureVentasIdVendedorColumn();
    await ensureUsuariosCorreoVerificadoColumn();
    await ensureUsuariosIdUsuarioCreadorColumn();
    await ensureSolicitudesRecuperacionTable();
    await ensureCodigosRecuperacionContrasenaTable();
    await ensurePendientesAltaUsuarioTable();
    await ensureDropCodigoProductoColumn();
    await ensureDetalleCompraPrecioListaDescuentoColumns();
    await ensureDetalleCompraRecepcionColumns();
    await ensureDetalleVentaDescuentoPctColumn();
    await ensureDetalleVentaGarantiaDiasColumn();
    await ensureGarantiasCasosTable();
    await ensureGarantiasCasosCoherenceTriggers();
    await ensureComprasMotivoAnulacionColumn();
    await ensureComprasEstadoRecibidaEnum();
    await ensureProductosEstadoStandbyEnum();
    await ensureMejorasIntegridadBd();
    await sincronizarEstadosProductosInventario();
    await seedRoleModulosMenuDefaults();
  } catch (e) {
    console.error('[BD] ensureDatabaseSchema:', e.message);
    throw e;
  }
}
