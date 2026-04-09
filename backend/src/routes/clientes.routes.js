import { Router } from 'express';
import {
  listarClientes,
  obtenerCliente,
  registrarCliente,
  actualizarClienteController,
  eliminarClienteController
} from '../controllers/clientes.controller.js';
import { validarCliente } from '../middlewares/validarClientes.middleware.js';

const router = Router();

router.get('/clientes', listarClientes);
router.get('/clientes/:id', obtenerCliente);
router.post('/clientes', validarCliente, registrarCliente);
router.put('/clientes/:id', validarCliente, actualizarClienteController);
router.delete('/clientes/:id', eliminarClienteController);

export default router;
