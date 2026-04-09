import sequelize from '../config/sequelize.js';
import { DataTypes } from 'sequelize';

const RolPermiso = sequelize.define('RolPermiso', {
  id_rol_permiso: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  id_rol: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  id_permiso: {
    type: DataTypes.INTEGER,
    allowNull: false
  }
}, {
  tableName: 'rol_permiso',
  timestamps: false
});

export default RolPermiso;

