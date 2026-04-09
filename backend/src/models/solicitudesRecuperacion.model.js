import pool from '../config/database.js';

export async function insertarSolicitudSiNoHayPendiente(id_usuario) {
  const [dup] = await pool.query(
    `SELECT id_solicitud FROM solicitudes_recuperacion_clave
     WHERE id_usuario = ? AND estado = 'pendiente' LIMIT 1`,
    [id_usuario]
  );
  if (dup.length) {
    return { creada: false, id_solicitud: dup[0].id_solicitud };
  }
  const [r] = await pool.query(
    `INSERT INTO solicitudes_recuperacion_clave (id_usuario) VALUES (?)`,
    [id_usuario]
  );
  return { creada: true, id_solicitud: r.insertId };
}

export async function listarSolicitudesPendientes() {
  const [rows] = await pool.query(
    `SELECT s.id_solicitud, s.fecha_solicitud, s.id_usuario,
            u.nombre_usuario, u.correo_usuario
     FROM solicitudes_recuperacion_clave s
     INNER JOIN usuarios u ON u.id_usuario = s.id_usuario
     WHERE s.estado = 'pendiente'
     ORDER BY s.fecha_solicitud ASC`
  );
  return rows;
}

export async function obtenerSolicitudPendientePorId(id_solicitud) {
  const [rows] = await pool.query(
    `SELECT * FROM solicitudes_recuperacion_clave
     WHERE id_solicitud = ? AND estado = 'pendiente'`,
    [id_solicitud]
  );
  return rows[0] || null;
}

export async function marcarSolicitudAtendida(id_solicitud, id_admin) {
  const [r] = await pool.query(
    `UPDATE solicitudes_recuperacion_clave
     SET estado = 'atendida', fecha_atencion = NOW(), id_admin_atendio = ?
     WHERE id_solicitud = ? AND estado = 'pendiente'`,
    [id_admin, id_solicitud]
  );
  return r.affectedRows > 0;
}
