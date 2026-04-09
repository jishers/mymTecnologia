import sequelize from '../config/sequelize.js';
import { DataTypes } from 'sequelize';

const Rol = sequelize.define('Rol', {
  id_rol: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  nombre_rol: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  modulos_menu: {
    type: DataTypes.JSON,
    allowNull: true
  }
}, {
  tableName: 'roles',
  timestamps: false
});

export default Rol;

