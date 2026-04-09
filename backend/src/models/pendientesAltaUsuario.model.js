import pool from '../config/database.js';

export async function invalidarPendientesCorreo(correo_usuario) {
  await pool.query(
    `UPDATE pendientes_alta_usuario SET usado = 1
     WHERE correo_usuario = ? AND usado = 0`,
    [correo_usuario]
  );
}

export async function insertarPendiente({
  correo_usuario,
  codigo,
  expira_en,
  id_admin_solicito,
  payload_json
}) {
  const [r] = await pool.query(
    `INSERT INTO pendientes_alta_usuario
     (correo_usuario, codigo, expira_en, id_admin_solicito, payload_json)
     VALUES (?, ?, ?, ?, ?)`,
    [correo_usuario, codigo, expira_en, id_admin_solicito, payload_json]
  );
  return r.insertId;
}

export async function eliminarPendientePorId(id_pendiente) {
  await pool.query(`DELETE FROM pendientes_alta_usuario WHERE id_pendiente = ?`, [
    id_pendiente
  ]);
}

export async function obtenerPendienteValido(correo_usuario, codigo) {
  const [rows] = await pool.query(
    `SELECT * FROM pendientes_alta_usuario
     WHERE correo_usuario = ? AND codigo = ? AND usado = 0 AND expira_en > NOW()
     ORDER BY id_pendiente DESC
     LIMIT 1`,
    [correo_usuario, codigo]
  );
  return rows[0] || null;
}

export async function marcarPendienteUsado(id_pendiente) {
  await pool.query(
    `UPDATE pendientes_alta_usuario SET usado = 1 WHERE id_pendiente = ?`,
    [id_pendiente]
  );
}
