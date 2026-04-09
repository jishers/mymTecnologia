import dotenv from 'dotenv';
dotenv.config();

import sequelize from '../config/sequelize.js';
import Rol from '../models/roles.model.js';
import Permiso from '../models/permisos.model.js';
import RolPermiso from '../models/rol_permiso.model.js';
import '../models/index.js';

const rolesIniciales = [
  { nombre_rol: 'Administrador' },
  { nombre_rol: 'Vendedor' },
  { nombre_rol: 'Almacenista' },
  { nombre_rol: 'Cliente' }
];

const permisosIniciales = [
  // Permisos de Usuarios
  { nombre_permiso: 'ver_usuarios', descripcion: 'Permite ver la lista de usuarios' },
  { nombre_permiso: 'gestionar_usuarios', descripcion: 'Permite crear, editar y eliminar usuarios' },
  
  // Permisos de Roles
  { nombre_permiso: 'ver_roles', descripcion: 'Permite ver la lista de roles' },
  { nombre_permiso: 'gestionar_roles', descripcion: 'Permite crear, editar y eliminar roles' },
  
  // Permisos de Permisos
  { nombre_permiso: 'ver_permisos', descripcion: 'Permite ver la lista de permisos' },
  { nombre_permiso: 'gestionar_permisos', descripcion: 'Permite crear, editar y eliminar permisos' },
  
  // Permisos de Productos
  { nombre_permiso: 'ver_productos', descripcion: 'Permite ver la lista de productos' },
  { nombre_permiso: 'gestionar_productos', descripcion: 'Permite crear, editar y eliminar productos' },
  
  // Permisos de Categorías
  { nombre_permiso: 'ver_categorias', descripcion: 'Permite ver la lista de categorías' },
  { nombre_permiso: 'gestionar_categorias', descripcion: 'Permite crear, editar y eliminar categorías' },
  
  // Permisos de Ventas
  { nombre_permiso: 'ver_ventas', descripcion: 'Permite ver la lista de ventas' },
  { nombre_permiso: 'gestionar_ventas', descripcion: 'Permite crear y gestionar ventas' },
  
  // Permisos de Compras
  { nombre_permiso: 'ver_compras', descripcion: 'Permite ver la lista de compras' },
  { nombre_permiso: 'gestionar_compras', descripcion: 'Permite crear y gestionar compras' },
  
  // Permisos de Proveedores
  { nombre_permiso: 'ver_proveedores', descripcion: 'Permite ver la lista de proveedores' },
  { nombre_permiso: 'gestionar_proveedores', descripcion: 'Permite crear, editar y eliminar proveedores' },
  
  // Permisos de Reportes
  { nombre_permiso: 'ver_reportes', descripcion: 'Permite ver reportes del sistema' },
  { nombre_permiso: 'gestionar_reportes', descripcion: 'Permite generar y exportar reportes' }
];

async function inicializarDatos() {
  try {
    console.log('Conectando a la base de datos...');
    await sequelize.authenticate();
    console.log('Conexión establecida correctamente\n');

    // Crear roles
    console.log('Creando roles...');
    for (const rolData of rolesIniciales) {
      const [rol, created] = await Rol.findOrCreate({
        where: { nombre_rol: rolData.nombre_rol },
        defaults: rolData
      });
      if (created) {
        console.log(`  Rol creado: ${rol.nombre_rol} (ID: ${rol.id_rol})`);
      } else {
        console.log(`  Rol ya existe: ${rol.nombre_rol} (ID: ${rol.id_rol})`);
      }
    }

    // Crear permisos
    console.log('\nCreando permisos...');
    for (const permisoData of permisosIniciales) {
      const [permiso, created] = await Permiso.findOrCreate({
        where: { nombre_permiso: permisoData.nombre_permiso },
        defaults: permisoData
      });
      if (created) {
        console.log(`  Permiso creado: ${permiso.nombre_permiso} (ID: ${permiso.id_permiso})`);
      } else {
        console.log(`  Permiso ya existe: ${permiso.nombre_permiso} (ID: ${permiso.id_permiso})`);
      }
    }

    // Obtener todos los roles y permisos
    const administrador = await Rol.findOne({ where: { nombre_rol: 'Administrador' } });
    const vendedor = await Rol.findOne({ where: { nombre_rol: 'Vendedor' } });
    const almacenista = await Rol.findOne({ where: { nombre_rol: 'Almacenista' } });
    const cliente = await Rol.findOne({ where: { nombre_rol: 'Cliente' } });

    const todosPermisos = await Permiso.findAll();
    const permisosVendedor = await Permiso.findAll({
      where: {
        nombre_permiso: ['ver_productos', 'ver_categorias', 'ver_ventas', 'gestionar_ventas']
      }
    });
    const permisosAlmacenista = await Permiso.findAll({
      where: {
        nombre_permiso: [
          'ver_productos', 'gestionar_productos',
          'ver_categorias', 'gestionar_categorias',
          'ver_compras', 'gestionar_compras',
          'ver_proveedores', 'gestionar_proveedores'
        ]
      }
    });
    const permisosCliente = await Permiso.findAll({
      where: {
        nombre_permiso: ['ver_productos', 'ver_categorias']
      }
    });

    // Asignar permisos a roles
    console.log('\nAsignando permisos a roles...');

    // Limpiar permisos existentes y asignar nuevos
    // Administrador: Todos los permisos
    await administrador.setPermisos(todosPermisos);
    console.log(`  Administrador: ${todosPermisos.length} permisos asignados`);

    // Vendedor
    await vendedor.setPermisos(permisosVendedor);
    console.log(`  Vendedor: ${permisosVendedor.length} permisos asignados`);

    // Almacenista
    await almacenista.setPermisos(permisosAlmacenista);
    console.log(`  Almacenista: ${permisosAlmacenista.length} permisos asignados`);

    // Cliente
    await cliente.setPermisos(permisosCliente);
    console.log(`  Cliente: ${permisosCliente.length} permisos asignados`);

    console.log('\nInicialización completada correctamente.');
    console.log('\nResumen:');
    console.log(`  - Roles creados: ${rolesIniciales.length}`);
    console.log(`  - Permisos creados: ${permisosIniciales.length}`);
    console.log('\nPuedes registrar usuarios con id_rol: 1 (Administrador)');

    process.exit(0);
  } catch (error) {
    console.error('Error durante la inicialización:', error);
    process.exit(1);
  }
}

inicializarDatos();
