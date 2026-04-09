import { Router } from 'express';
import {
  listarMarcas,
  registrarMarca,
  actualizarMarcaController,
  eliminarMarcaController
} from '../controllers/marcas.controller.js';
import {
  validarMarcaNombre,
  validarMarcaActualizacion
} from '../middlewares/validarMarcaNombre.middleware.js';
import { autenticar } from '../middlewares/auth.middleware.js';

const router = Router();

router.get('/marcas', listarMarcas);
router.post('/marcas', autenticar, validarMarcaNombre, registrarMarca);
router.put('/marcas/:id', autenticar, validarMarcaActualizacion, actualizarMarcaController);
router.delete('/marcas/:id', autenticar, eliminarMarcaController);

export default router;
