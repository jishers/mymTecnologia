import { Router } from 'express';
import {
  listarCategorias,
  registrarCategoria,
  actualizarCategoriaController,
  eliminarCategoriaController
} from '../controllers/categorias.controller.js';

import { validarCategoria } from '../middlewares/validarCategorias.middleware.js';

const router = Router();

router.get('/categorias', listarCategorias);
router.post('/categorias', validarCategoria, registrarCategoria);
router.put('/categorias/:id', validarCategoria, actualizarCategoriaController);
router.delete('/categorias/:id', eliminarCategoriaController);

export default router;
