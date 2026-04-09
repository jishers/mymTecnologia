import { modulosEfectivos } from './modulosNav.js';

export function serializarUsuarioCliente(usuario) {
  if (!usuario) return null;
  const u = usuario.get ? usuario.get({ plain: true }) : usuario;
  const permisos = (u.rol?.Permisos || []).map((p) => p.nombre_permiso);
  return {
    id_usuario: u.id_usuario,
    nombre_usuario: u.nombre_usuario,
    correo_usuario: u.correo_usuario,
    estado: u.estado === 'inactivo' ? 'inactivo' : 'activo',
    correo_verificado: Boolean(u.correo_verificado),
    telefono: u.telefono,
    direccion: u.direccion,
    id_rol: u.id_rol,
    rol: u.rol
      ? {
          id_rol: u.rol.id_rol,
          nombre_rol: u.rol.nombre_rol,
          modulos_menu: u.rol.modulos_menu ?? null
        }
      : null,
    permisos,
    modulos_permitidos: u.modulos_permitidos ?? null,
    modulos_visibles: modulosEfectivos(u)
  };
}
