/* =============================================================================
   MYM TECNOLOGÍA – Script de creación inicial para MySQL 8.0+ (utf8mb4)

   MODELO ENTIDAD–RELACIÓN (lectura para herramientas de diagrama)
   ---------------------------------------------------------------------------
   • No hay “ciclos” de integridad incorrectos: no existe una cadena de FK
     obligatorias A→B→…→A que impida crear filas en orden válido (con
     FOREIGN_KEY_CHECKS=0 en la carga inicial).

   • Lo que en el diagrama parece “circuito” suele ser:
     (1) Tabla puente rol_permiso (N:M entre roles y permisos): es normal.
     (2) solicitudes_recuperacion_clave con dos FK a usuarios: una es el
         solicitante, otra el administrador que atiende (id_admin_atendio);
         son dos papeles distintos, no redundancia.
     (3) productos enlaza categorías y marcas; ventas y compras enlazan
         productos por detalle: es un “hub” de inventario, no un ciclo.

   • proveedores.id_usuario es opcional (usuario interno asociado al alta).

   • Garantías (garantias_casos): en el diagrama parece un “circuito” porque hay
     FK a ventas, a detalle_venta_producto, a productos y a proveedores.
     No es un ciclo lógico incorrecto:
     – id_detalle_venta_producto es la clave de enlace real a la línea vendida.
     – id_venta e id_producto están duplicados a propósito (desnormalización) para
       consultas rápidas e índices; en teoría se obtienen desde el detalle.
     – id_proveedor_trazado / id_compra_trazada son “foto” de trazabilidad al
       momento del reclamo (no se recalcula si cambia el histórico de compras).
     La BD incluye triggers BEFORE INSERT/UPDATE que obligan a que id_venta e
     id_producto coincidan con detalle_venta_producto (coherencia sin quitar FK).

   • Mejoras de integridad (v2): índices en filtros frecuentes; CHECK en montos y
     stocks; totales de venta/compra recalculados por triggers desde líneas;
     factura Emitida alineada con total de venta; ON DELETE RESTRICT en líneas de
     venta y facturas para no borrar ventas con historial por accidente.

   Uso típico: mysql -u USUARIO -p < bd_mymTech.sql

   Reinstalación (desarrollo): descomentar DROP DATABASE abajo.
   ============================================================================= */

-- DROP DATABASE IF EXISTS mym_technology;

CREATE DATABASE IF NOT EXISTS mym_technology
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE mym_technology;

SET FOREIGN_KEY_CHECKS = 0;

/* -------------------------------------------------------------------------- */
/* ROLES Y PERMISOS */
/* -------------------------------------------------------------------------- */

CREATE TABLE roles (
    id_rol INT AUTO_INCREMENT PRIMARY KEY,
    nombre_rol VARCHAR(50) NOT NULL,
    modulos_menu JSON NULL COMMENT 'Módulos del menú lateral; NULL en Administrador = acceso total',
    UNIQUE KEY uk_roles_nombre (nombre_rol)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Catálogo de roles';

CREATE TABLE permisos (
    id_permiso INT AUTO_INCREMENT PRIMARY KEY,
    nombre_permiso VARCHAR(50) NOT NULL,
    descripcion TEXT,
    UNIQUE KEY uk_permisos_nombre (nombre_permiso)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Catálogo de permisos';

/* Puente N:M roles ↔ permisos (no eliminar: la app usa rol_permiso) */
CREATE TABLE rol_permiso (
    id_rol_permiso INT AUTO_INCREMENT PRIMARY KEY,
    id_rol INT NOT NULL,
    id_permiso INT NOT NULL,
    UNIQUE KEY uk_rol_permiso (id_rol, id_permiso),
    CONSTRAINT fk_rolperm_rol FOREIGN KEY (id_rol) REFERENCES roles(id_rol)
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_rolperm_perm FOREIGN KEY (id_permiso) REFERENCES permisos(id_permiso)
      ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='N:M roles y permisos';

/* -------------------------------------------------------------------------- */
/* USUARIOS */
/* -------------------------------------------------------------------------- */

CREATE TABLE usuarios (
    id_usuario INT AUTO_INCREMENT PRIMARY KEY,
    id_rol INT NOT NULL,
    id_usuario_creador INT NULL COMMENT 'Admin que dio de alta la cuenta (flujo verificación correo)',
    nombre_usuario VARCHAR(100) NOT NULL,
    correo_usuario VARCHAR(300) NOT NULL,
    correo_verificado TINYINT NOT NULL DEFAULT 0 COMMENT 'Correo confirmado; habilita solicitud de recuperación de clave',
    telefono VARCHAR(20) UNIQUE,
    direccion VARCHAR(255),
    contraseña VARCHAR(500) NOT NULL,
    estado ENUM('activo','inactivo') DEFAULT 'activo',
    fecha_registro DATETIME DEFAULT CURRENT_TIMESTAMP,
    modulos_permitidos JSON NULL COMMENT 'Módulos del menú; NULL = defecto por rol (no administrador)',
    UNIQUE KEY uk_usuarios_correo (correo_usuario),
    KEY idx_usuarios_rol (id_rol),
    KEY idx_usuarios_creador (id_usuario_creador),
    CONSTRAINT fk_usuarios_rol FOREIGN KEY (id_rol) REFERENCES roles(id_rol)
      ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_usuarios_creado_por FOREIGN KEY (id_usuario_creador) REFERENCES usuarios(id_usuario)
      ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE solicitudes_recuperacion_clave (
    id_solicitud INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NOT NULL COMMENT 'Usuario que solicita el cambio de clave',
    estado ENUM('pendiente','atendida') NOT NULL DEFAULT 'pendiente',
    fecha_solicitud DATETIME DEFAULT CURRENT_TIMESTAMP,
    fecha_atencion DATETIME NULL,
    id_admin_atendio INT NULL COMMENT 'Usuario interno que atendió (misma tabla usuarios)',
    CONSTRAINT fk_solrec_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_solrec_admin FOREIGN KEY (id_admin_atendio) REFERENCES usuarios(id_usuario)
      ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Dos FK a usuarios: solicitante y administrador (roles distintos)';

CREATE TABLE codigos_recuperacion_contrasena (
    id_codigo INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NOT NULL,
    codigo CHAR(6) NOT NULL,
    expira_en DATETIME NOT NULL,
    usado TINYINT NOT NULL DEFAULT 0,
    creado_en DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_codrec_usuario_usado (id_usuario, usado),
    CONSTRAINT fk_codrec_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
      ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE pendientes_alta_usuario (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* -------------------------------------------------------------------------- */
/* CLIENTES */
/* -------------------------------------------------------------------------- */

CREATE TABLE clientes (
    id_cliente INT AUTO_INCREMENT PRIMARY KEY,
    nombre_cliente VARCHAR(100) NOT NULL,
    apellido_cliente VARCHAR(100) NOT NULL,
    tipo_documento ENUM('CC','CE','NIT') NOT NULL,
    numero_documento VARCHAR(20) NOT NULL,
    correo VARCHAR(300) UNIQUE,
    contraseña VARCHAR(500) NOT NULL,
    telefono VARCHAR(20) UNIQUE,
    direccion VARCHAR(255),
    ciudad VARCHAR(100) NULL,
    fecha_registro DATETIME DEFAULT CURRENT_TIMESTAMP,
    estado ENUM('activo','inactivo') DEFAULT 'activo',
    CONSTRAINT uk_cliente_documento UNIQUE (tipo_documento, numero_documento)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* -------------------------------------------------------------------------- */
/* MARCAS, CATEGORÍAS Y PRODUCTOS */
/* -------------------------------------------------------------------------- */

CREATE TABLE marcas (
    id_marca INT AUTO_INCREMENT PRIMARY KEY,
    nombre_marca VARCHAR(120) NOT NULL,
    estado ENUM('activo','inactivo') DEFAULT 'activo',
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_marca_nombre (nombre_marca)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE categorias (
    id_categoria INT AUTO_INCREMENT PRIMARY KEY,
    nombre_categoria VARCHAR(100) NOT NULL,
    descripcion TEXT,
    estado ENUM('activo','inactivo') DEFAULT 'activo',
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE productos (
    id_producto INT AUTO_INCREMENT PRIMARY KEY,
    id_categoria INT,
    id_marca INT NULL,
    nombre_producto VARCHAR(200) NOT NULL,
    descripcion TEXT,
    precio_producto_venta DECIMAL(10,2) NOT NULL,
    costo DECIMAL(10,2) DEFAULT 0,
    imagen VARCHAR(255),
    stock_actual INT NOT NULL DEFAULT 0,
    stock_minimo INT NOT NULL DEFAULT 0,
    estado ENUM('activo','inactivo','sin_stock','standby') DEFAULT 'activo',
    fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_actualizacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_productos_categoria FOREIGN KEY (id_categoria) REFERENCES categorias(id_categoria)
      ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_productos_marca FOREIGN KEY (id_marca) REFERENCES marcas(id_marca)
      ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT chk_productos_stock_nonneg CHECK (stock_actual >= 0 AND stock_minimo >= 0),
    CONSTRAINT chk_productos_precio_nonneg CHECK (precio_producto_venta >= 0 AND costo >= 0),
    KEY idx_productos_estado (estado),
    KEY idx_productos_categoria (id_categoria),
    KEY idx_productos_marca (id_marca),
    KEY idx_productos_estado_cat (estado, id_categoria)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* -------------------------------------------------------------------------- */
/* PROVEEDORES Y COMPRAS */
/* -------------------------------------------------------------------------- */

CREATE TABLE proveedores (
    id_proveedor INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NULL COMMENT 'Usuario que registró/da seguimiento (opcional)',
    nombre_proveedor VARCHAR(150),
    tipo_documento ENUM('CC','NIT') NOT NULL,
    numero_documento VARCHAR(20) NOT NULL,
    telefono VARCHAR(30),
    correo VARCHAR(150),
    direccion VARCHAR(255),
    ciudad VARCHAR(100),
    estado ENUM('activo','inactivo') DEFAULT 'activo',
    metodo_pago ENUM('Efectivo','Transferencia') DEFAULT 'Efectivo',
    tiempo_entrega_dias INT,
    observaciones TEXT,
    CONSTRAINT fk_proveedores_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
      ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE compras (
    id_compra INT AUTO_INCREMENT PRIMARY KEY,
    id_proveedor INT NOT NULL,
    fecha_compra DATETIME DEFAULT CURRENT_TIMESTAMP,
    total_compra DECIMAL(12,2) DEFAULT 0,
    estado ENUM('registrada','recibida','anulada') DEFAULT 'registrada' COMMENT 'recibida = mercancía recibida/autorizada; no anulable',
    motivo_anulacion TEXT NULL COMMENT 'Motivo u observación al anular la compra (auditoría)',
    CONSTRAINT chk_compras_total_nonneg CHECK (total_compra >= 0),
    CONSTRAINT fk_compras_proveedor FOREIGN KEY (id_proveedor) REFERENCES proveedores(id_proveedor)
      ON DELETE RESTRICT ON UPDATE CASCADE,
    KEY idx_compras_fecha (fecha_compra),
    KEY idx_compras_prov_fecha (id_proveedor, fecha_compra),
    KEY idx_compras_estado (estado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE detalle_compra_producto (
    id_detalle_compra_producto INT AUTO_INCREMENT PRIMARY KEY,
    id_compra INT NOT NULL,
    id_producto INT NOT NULL,
    cantidad INT NOT NULL,
    cantidad_recibida INT NULL COMMENT 'Cantidad realmente recibida; si es NULL se usa la cantidad pedida original',
    precio_unitario DECIMAL(10,2) NOT NULL COMMENT 'Valor unitario efectivamente pagado al proveedor (precio factura, con IVA en el precio; no es la base gravable)',
    precio_lista_con_iva DECIMAL(10,2) NULL COMMENT 'Precio unitario con IVA antes del descuento (referencia factura)',
    descuento_pct DECIMAL(5,2) NOT NULL DEFAULT 0 COMMENT 'Descuento % sobre el precio con IVA',
    observacion_recibida TEXT NULL COMMENT 'Observación en la recepción / diferencias de cantidad',
    subtotal DECIMAL(10,2) GENERATED ALWAYS AS (cantidad * precio_unitario) STORED,
    CONSTRAINT chk_dcp_cantidad_pos CHECK (cantidad > 0),
    CONSTRAINT fk_detallecompra_compra FOREIGN KEY (id_compra) REFERENCES compras(id_compra)
      ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT fk_detallecompra_producto FOREIGN KEY (id_producto) REFERENCES productos(id_producto)
      ON DELETE RESTRICT ON UPDATE CASCADE,
    KEY idx_dcp_producto (id_producto)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* -------------------------------------------------------------------------- */
/* VENTAS */
/* -------------------------------------------------------------------------- */

CREATE TABLE ventas (
    id_venta INT AUTO_INCREMENT PRIMARY KEY,
    id_cliente INT,
    id_vendedor INT NULL,
    fecha_venta DATETIME DEFAULT CURRENT_TIMESTAMP,
    metodo_pago ENUM('Transferencia','Efectivo','Tarjeta','Pasarela'),
    total DECIMAL(10,2),
    estado ENUM('Pendiente','Pagado','Entregado','Cancelado') DEFAULT 'Pendiente',
    CONSTRAINT chk_ventas_total_nonneg CHECK (total IS NULL OR total >= 0),
    KEY idx_ventas_cliente (id_cliente),
    KEY idx_ventas_vendedor (id_vendedor),
    KEY idx_ventas_fecha (fecha_venta),
    KEY idx_ventas_estado_fecha (estado, fecha_venta),
    CONSTRAINT fk_ventas_cliente FOREIGN KEY (id_cliente) REFERENCES clientes(id_cliente)
      ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT fk_ventas_vendedor FOREIGN KEY (id_vendedor) REFERENCES usuarios(id_usuario)
      ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE detalle_venta_producto (
    id_detalle_venta_producto INT AUTO_INCREMENT PRIMARY KEY,
    id_venta INT NOT NULL,
    id_producto INT NOT NULL,
    cantidad INT NOT NULL,
    precio_unitario DECIMAL(10,2) NOT NULL COMMENT 'Precio unitario cobrado (con descuento aplicado)',
    descuento_pct DECIMAL(5,2) NOT NULL DEFAULT 0 COMMENT 'Descuento % sobre precio de lista (trazabilidad; no se imprime en factura)',
    garantia_dias INT NULL COMMENT 'Días de garantía por línea; NULL = sin cobertura',
    subtotal DECIMAL(10,2) GENERATED ALWAYS AS (cantidad * precio_unitario) STORED,
    CONSTRAINT chk_dvp_cantidad_pos CHECK (cantidad > 0),
    CONSTRAINT fk_detalleventa_venta FOREIGN KEY (id_venta) REFERENCES ventas(id_venta)
      ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT fk_detalleventa_producto FOREIGN KEY (id_producto) REFERENCES productos(id_producto)
      ON DELETE RESTRICT ON UPDATE CASCADE,
    KEY idx_dvp_producto (id_producto)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

/* -------------------------------------------------------------------------- */
/* OPERACIONES DE DATOS (IMPORT / EXPORT) */
/* -------------------------------------------------------------------------- */

CREATE TABLE operacion_datos (
    id_operacion_datos INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NOT NULL,
    tipo_operacion ENUM('IMPORTACION','EXPORTACION') NOT NULL,
    tipo_archivo VARCHAR(50) NOT NULL,
    nombre_archivo VARCHAR(255) NOT NULL,
    ruta_archivo VARCHAR(500) NOT NULL,
    tabla_afectada VARCHAR(100),
    registros_afectados INT,
    fecha_operacion DATETIME DEFAULT CURRENT_TIMESTAMP,
    descripcion TEXT,
    CONSTRAINT fk_operacion_usuario FOREIGN KEY (id_usuario) REFERENCES usuarios(id_usuario)
      ON DELETE RESTRICT ON UPDATE CASCADE,
    KEY idx_opdat_fecha (fecha_operacion),
    KEY idx_opdat_usuario_fecha (id_usuario, fecha_operacion)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Auditoría: impide borrar usuario con operaciones registradas';

/* -------------------------------------------------------------------------- */
/* FACTURAS */
/* -------------------------------------------------------------------------- */

CREATE TABLE facturas (
    id_factura INT AUTO_INCREMENT PRIMARY KEY,
    numero_factura INT NOT NULL UNIQUE,
    id_venta INT NOT NULL,
    fecha_emision DATETIME DEFAULT CURRENT_TIMESTAMP,
    total DECIMAL(10,2) NOT NULL,
    estado ENUM('Emitida','Anulada') DEFAULT 'Emitida',
    CONSTRAINT chk_facturas_total_nonneg CHECK (total >= 0),
    KEY idx_facturas_venta (id_venta),
    KEY idx_facturas_fecha (fecha_emision),
    CONSTRAINT fk_facturas_venta FOREIGN KEY (id_venta) REFERENCES ventas(id_venta)
      ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE garantias_casos (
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
  COMMENT='Reclamos de garantía por línea de venta';

/* Coherencia: id_venta e id_producto deben coincidir con la línea (evita rutas
   contradictorias entre las mismas entidades).
   No se usa DROP TRIGGER IF EXISTS: en BD nueva MySQL igual emite aviso 1360;
   para reinstalar, descomentar DROP DATABASE arriba o borrar los triggers a mano. */
DELIMITER //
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
END//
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
END//

/* Totales desde líneas → cabeceras; facturas en estado Emitida alineadas al total de la venta */
CREATE TRIGGER trg_dvp_ai_recalc_venta_total
AFTER INSERT ON detalle_venta_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(10,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_venta_producto WHERE id_venta = NEW.id_venta;
  UPDATE ventas SET total = t WHERE id_venta = NEW.id_venta;
  UPDATE facturas SET total = t WHERE id_venta = NEW.id_venta AND estado = 'Emitida';
END//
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
END//
CREATE TRIGGER trg_dvp_ad_recalc_venta_total
AFTER DELETE ON detalle_venta_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(10,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_venta_producto WHERE id_venta = OLD.id_venta;
  UPDATE ventas SET total = t WHERE id_venta = OLD.id_venta;
  UPDATE facturas SET total = t WHERE id_venta = OLD.id_venta AND estado = 'Emitida';
END//
CREATE TRIGGER trg_dcp_ai_recalc_compra_total
AFTER INSERT ON detalle_compra_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(12,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_compra_producto WHERE id_compra = NEW.id_compra;
  UPDATE compras SET total_compra = t WHERE id_compra = NEW.id_compra;
END//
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
END//
CREATE TRIGGER trg_dcp_ad_recalc_compra_total
AFTER DELETE ON detalle_compra_producto
FOR EACH ROW
BEGIN
  DECLARE t DECIMAL(12,2);
  SELECT COALESCE(SUM(subtotal), 0) INTO t FROM detalle_compra_producto WHERE id_compra = OLD.id_compra;
  UPDATE compras SET total_compra = t WHERE id_compra = OLD.id_compra;
END//
DELIMITER ;

/* -------------------------------------------------------------------------- */
/* TRIGGER: stock al comprar (detalle_compra_producto) */
/* Stock de ventas: no se resta al insertar detalle; se descuenta al pasar la
   venta a Pagado/Entregado (lógica en Node). */
/* -------------------------------------------------------------------------- */

DELIMITER //

CREATE TRIGGER trg_sumar_stock
AFTER INSERT ON detalle_compra_producto
FOR EACH ROW
BEGIN
    UPDATE productos
    SET stock_actual = stock_actual + NEW.cantidad,
        costo = NEW.precio_unitario,
        estado = CASE
          WHEN estado = 'sin_stock' AND stock_actual + NEW.cantidad > 0 THEN 'activo'
          ELSE estado
        END
    WHERE id_producto = NEW.id_producto;
END;
//

DELIMITER ;

SET FOREIGN_KEY_CHECKS = 1;

/* =============================================================================
   DATOS INICIALES
   ============================================================================= */

/* Marcas base */
INSERT INTO marcas (nombre_marca, estado) VALUES
  ('Genérico', 'activo'),
  ('Samsung', 'activo'),
  ('LG', 'activo'),
  ('HP', 'activo');

/* Roles: modulos_menu NULL = administrador (acceso total en app);
   Vendedor/Almacenista: menú asignable sin Usuarios; Cliente: vista restringida */
INSERT INTO roles (nombre_rol, modulos_menu) VALUES
  ('Administrador', NULL),
  (
    'Vendedor',
    JSON_ARRAY(
      'Dashboard','Productos','Categorías','Marcas','Proveedores','Compras',
      'Ventas','Facturas','Reportes','Historial','Garantías'
    )
  ),
  (
    'Almacenista',
    JSON_ARRAY(
      'Dashboard','Productos','Categorías','Marcas','Proveedores','Compras',
      'Ventas','Facturas','Reportes','Historial','Garantías'
    )
  ),
  (
    'Cliente',
    JSON_ARRAY('Dashboard','Productos','Categorías')
  );

/* Permisos (orden fijo: id_permiso 1..18) */
INSERT INTO permisos (nombre_permiso, descripcion) VALUES
  ('ver_usuarios', 'Permite ver la lista de usuarios'),
  ('gestionar_usuarios', 'Permite crear, editar y eliminar usuarios'),
  ('ver_roles', 'Permite ver la lista de roles'),
  ('gestionar_roles', 'Permite crear, editar y eliminar roles'),
  ('ver_permisos', 'Permite ver la lista de permisos'),
  ('gestionar_permisos', 'Permite crear, editar y eliminar permisos'),
  ('ver_productos', 'Permite ver la lista de productos'),
  ('gestionar_productos', 'Permite crear, editar y eliminar productos'),
  ('ver_categorias', 'Permite ver la lista de categorías'),
  ('gestionar_categorias', 'Permite crear, editar y eliminar categorías'),
  ('ver_ventas', 'Permite ver la lista de ventas'),
  ('gestionar_ventas', 'Permite crear y gestionar ventas'),
  ('ver_compras', 'Permite ver la lista de compras'),
  ('gestionar_compras', 'Permite crear y gestionar compras'),
  ('ver_proveedores', 'Permite ver la lista de proveedores'),
  ('gestionar_proveedores', 'Permite crear, editar y eliminar proveedores'),
  ('ver_reportes', 'Permite ver reportes del sistema'),
  ('gestionar_reportes', 'Permite generar y exportar reportes');

/* rol_permiso: id_rol 1=Admin, 2=Vendedor, 3=Almacenista, 4=Cliente */
INSERT INTO rol_permiso (id_rol, id_permiso) VALUES
  /* Administrador: todos */
  (1,1),(1,2),(1,3),(1,4),(1,5),(1,6),(1,7),(1,8),(1,9),(1,10),(1,11),(1,12),(1,13),(1,14),(1,15),(1,16),(1,17),(1,18),
  /* Vendedor */
  (2,7),(2,9),(2,11),(2,12),
  /* Almacenista */
  (3,7),(3,8),(3,9),(3,10),(3,13),(3,14),(3,15),(3,16),
  /* Cliente */
  (4,7),(4,9);

/* Usuario administrador principal
   Contraseña en texto plano (solo referencia): mymTecnologia2026
   Hash bcrypt $2b$10$... compatible con backend */
INSERT INTO usuarios (
  id_rol,
  nombre_usuario,
  correo_usuario,
  correo_verificado,
  telefono,
  direccion,
  contraseña,
  estado
)
SELECT
  r.id_rol,
  'Administrador_Principal',
  'mymTecnologia@gmail.com',
  1,
  '3211234567',
  'Palmira Valle',
  '$2b$10$/50wnUOgdFzbgn8ARmyqx.AlVNsNIZBqyVLeEjQXkf2nU.iYXupnS',
  'activo'
FROM roles r
WHERE r.nombre_rol = 'Administrador'
LIMIT 1;

/*
  Migración manual si la BD ya existía sin estado «recibida» (ejecutar una sola vez):
  ALTER TABLE compras
    MODIFY COLUMN estado ENUM('registrada','recibida','anulada') NOT NULL DEFAULT 'registrada'
    COMMENT 'recibida = mercancía recibida/autorizada; no anulable';
*/
