// Cargar primero las asociaciones Sequelize (Usuario–Rol–Permisos) para que /api/auth/login funcione
import './models/index.js';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import pool from './config/database.js';
import productosRoutes from './routes/productos.routes.js';
import categoriasRoutes from './routes/categorias.routes.js';
import proveedoresRoutes from './routes/proveedores.routes.js';
import comprasRoutes from './routes/compras.routes.js';
import clientesRoutes from './routes/clientes.routes.js';
import ventasRoutes from './routes/ventas.routes.js';
import operacionDatosRoutes from './routes/operacionDatos.routes.js';
import facturasRoutes from './routes/facturas.routes.js';
import authRoutes from './routes/auth.routes.js';
import usuariosRoutes from './routes/usuarios.routes.js';
import rolesRoutes from './routes/roles.routes.js';
import permisosRoutes from './routes/permisos.routes.js';
import marcasRoutes from './routes/marcas.routes.js';
import reportesRoutes from './routes/reportes.routes.js';
import garantiasRoutes from './routes/garantias.routes.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Middlewares
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads')));
app.use('/api', productosRoutes);
app.use('/api', categoriasRoutes);
app.use('/api', proveedoresRoutes);
app.use('/api', comprasRoutes);
app.use('/api', clientesRoutes);
app.use('/api', ventasRoutes);
app.use('/api', operacionDatosRoutes);
app.use('/api', facturasRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/roles', rolesRoutes);
app.use('/api/permisos', permisosRoutes);
app.use('/api', marcasRoutes);
app.use('/api/reportes', reportesRoutes);
app.use('/api', garantiasRoutes);

// Ruta de prueba
app.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT 1');
    res.json({
      message: 'Conexión a MySQL exitosa',
      test: rows
    });
  } catch (error) {
    res.status(500).json({
      error: 'Error conectando a MySQL',
      details: error.message
    });
  }
});

export default app;
