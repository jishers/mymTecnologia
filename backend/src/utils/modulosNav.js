export const NAV_MODULOS_MENU = [
  'Dashboard',
  'Productos',
  'Categorías',
  'Marcas',
  'Proveedores',
  'Compras',
  'Ventas',
  'Garantías',
  'Facturas',
  'Reportes',
  'Usuarios',
  'Historial'
];

export const MODULOS_ASIGNABLES = NAV_MODULOS_MENU.filter((m) => m !== 'Usuarios');

export const MODULOS_VISTA_CLIENTE = ['Dashboard', 'Productos', 'Categorías'];

export function normalizarModulosGuardados(arr) {
  if (!Array.isArray(arr)) return [];
  return [...new Set(arr.filter((m) => MODULOS_ASIGNABLES.includes(m)))];
}

export function normalizarModulosMenuRol(nombreRol, arr) {
  if (nombreRol === 'Administrador') return null;
  const lista = Array.isArray(arr) ? arr : [];
  if (nombreRol === 'Cliente') {
    return normalizarModulosGuardados(lista).filter((m) =>
      MODULOS_VISTA_CLIENTE.includes(m)
    );
  }
  return normalizarModulosGuardados(lista);
}

function modulosDesdeDefinicionRol(nombreRol, modulos_menu) {
  if (nombreRol === 'Administrador') return [...NAV_MODULOS_MENU];
  if (nombreRol === 'Cliente') {
    if (modulos_menu == null || !Array.isArray(modulos_menu)) {
      return [...MODULOS_VISTA_CLIENTE];
    }
    if (modulos_menu.length === 0) return [];
    const cleaned = normalizarModulosGuardados(modulos_menu).filter((m) =>
      MODULOS_VISTA_CLIENTE.includes(m)
    );
    return cleaned;
  }
  if (modulos_menu == null || !Array.isArray(modulos_menu)) {
    return [...MODULOS_ASIGNABLES];
  }
  if (modulos_menu.length === 0) return [];
  return normalizarModulosGuardados(modulos_menu);
}

export function modulosEfectivos(usuario) {
  if (!usuario?.rol?.nombre_rol) return ['Dashboard'];
  const nombre = usuario.rol.nombre_rol;
  const menu = usuario.rol.modulos_menu;
  if (menu != null && Array.isArray(menu)) {
    return modulosDesdeDefinicionRol(nombre, menu);
  }
  if (nombre === 'Administrador') return [...NAV_MODULOS_MENU];
  const legacy = usuario.modulos_permitidos;
  if (Array.isArray(legacy) && legacy.length > 0 && nombre !== 'Cliente') {
    const cleaned = normalizarModulosGuardados(legacy);
    return cleaned.length > 0 ? cleaned : [];
  }
  return modulosDesdeDefinicionRol(nombre, null);
}
