import sequelize from '../config/sequelize.js';
import { DataTypes } from 'sequelize';
import bcrypt from 'bcrypt';

const Usuario = sequelize.define('Usuario', {
  id_usuario: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  id_rol: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  id_usuario_creador: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'id_usuario_creador',
    comment: 'Usuario interno que registró esta cuenta (flujo alta con correo)'
  },
  nombre_usuario: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  correo_usuario: {
    type: DataTypes.STRING(300),
    allowNull: false,
    unique: true,
    validate: {
      isEmail: true
    }
  },
  correo_verificado: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'correo_verificado'
  },
  telefono: {
    type: DataTypes.STRING(20),
    allowNull: true,
    unique: true
  },
  direccion: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  contraseña: {
    type: DataTypes.STRING(500),
    allowNull: false
  },
  fecha_registro: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  estado: {
    type: DataTypes.ENUM('activo', 'inactivo'),
    allowNull: false,
    defaultValue: 'activo'
  },
  modulos_permitidos: {
    type: DataTypes.JSON,
    allowNull: true
  }
}, {
  tableName: 'usuarios',
  timestamps: false,
  hooks: {
    beforeCreate: async (usuario) => {
      if (usuario.contraseña) {
        const salt = await bcrypt.genSalt(10);
        usuario.contraseña = await bcrypt.hash(usuario.contraseña, salt);
      }
    },
    beforeUpdate: async (usuario) => {
      if (usuario.changed('contraseña')) {
        const salt = await bcrypt.genSalt(10);
        usuario.contraseña = await bcrypt.hash(usuario.contraseña, salt);
      }
    }
  }
});

// Método para comparar contraseñas
Usuario.prototype.validarContraseña = async function(contraseña) {
  return await bcrypt.compare(contraseña, this.contraseña);
};

// Las relaciones se definirán en models/index.js para evitar dependencias circulares

export default Usuario;

