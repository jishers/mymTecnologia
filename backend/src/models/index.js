// Archivo para inicializar todos los modelos y sus relaciones
import sequelize from '../config/sequelize.js';
import Usuario from './usuarios.model.js';
import Rol from './roles.model.js';
import Permiso from './permisos.model.js';
import RolPermiso from './rol_permiso.model.js';

// Definir relaciones aquí para evitar dependencias circulares

// Relación Usuario - Rol
Usuario.belongsTo(Rol, {
  foreignKey: 'id_rol',
  as: 'rol'
});

Usuario.belongsTo(Usuario, {
  foreignKey: 'id_usuario_creador',
  as: 'usuario_creador'
});

Rol.hasMany(Usuario, {
  foreignKey: 'id_rol',
  as: 'usuarios'
});

// Relación Rol - Permiso (Many-to-Many a través de RolPermiso)
Rol.belongsToMany(Permiso, {
  through: RolPermiso,
  foreignKey: 'id_rol',
  otherKey: 'id_permiso',
  as: 'Permisos'
});

Permiso.belongsToMany(Rol, {
  through: RolPermiso,
  foreignKey: 'id_permiso',
  otherKey: 'id_rol',
  as: 'Roles'
});

// Función para sincronizar modelos con la base de datos
export const sincronizarModelos = async (force = false) => {
  try {
    await sequelize.authenticate();
    console.log('Conexión a la base de datos establecida correctamente.');

    // Sincronizar modelos (force: true elimina y recrea las tablas)
    await sequelize.sync({ force });
    console.log('Modelos sincronizados correctamente.');
  } catch (error) {
    console.error('Error al sincronizar modelos:', error);
    throw error;
  }
};

export {
  sequelize,
  Usuario,
  Rol,
  Permiso,
  RolPermiso
};

