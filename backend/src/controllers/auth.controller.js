import Usuario from '../models/usuarios.model.js';
import Rol from '../models/roles.model.js';
import Permiso from '../models/permisos.model.js';
import sequelize from '../config/sequelize.js';
import { Op } from 'sequelize';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import {
  esCorreoConDominioValido,
  esSoloLetrasNombre,
  esTelefonoColombiaValido
} from '../utils/validacionesColombia.js';
import { serializarUsuarioCliente } from '../utils/serializarUsuario.js';
import {
  insertarSolicitudSiNoHayPendiente
} from '../models/solicitudesRecuperacion.model.js';
import {
  invalidarCodigosActivosUsuario,
  insertarCodigo,
  eliminarCodigoPorId,
  codigoRecuperacionValido,
  consumirCodigoValido
} from '../models/codigosRecuperacionContrasena.model.js';
import { validarPoliticaContraseña } from '../utils/politicaContraseña.js';
import { enviarCodigoRecuperacionContrasena as enviarCorreoConCodigo } from '../services/mail.service.js';

const MSJ_CORREO_NO_USUARIO_REGISTRADO =
  'Este correo no está registrado como usuario del sistema.';

/**
 * Busca en `usuarios` por correo (coincidencia exacta o solo distinta en mayúsculas/minúsculas).
 * No acepta correos que no existan en esa tabla.
 */
async function buscarUsuarioEnTablaUsuarios(correoTrimmed) {
  const correo = String(correoTrimmed).trim();
  if (!correo) return null;

  let u = await Usuario.findOne({
    where: { correo_usuario: correo },
    attributes: ['id_usuario', 'nombre_usuario', 'correo_usuario']
  });
  if (u) return u;

  return Usuario.findOne({
    where: sequelize.where(
      sequelize.fn('LOWER', sequelize.col('correo_usuario')),
      Op.eq,
      correo.toLowerCase()
    ),
    attributes: ['id_usuario', 'nombre_usuario', 'correo_usuario']
  });
}

// Generar token JWT
const generarToken = (usuario) => {
  return jwt.sign(
    {
      id_usuario: usuario.id_usuario,
      id_rol: usuario.id_rol,
      correo_usuario: usuario.correo_usuario
    },
    process.env.JWT_SECRET || 'tu_secreto_jwt_aqui',
    {
      expiresIn: '24h'
    }
  );
};

// REGISTRO DE USUARIO
export const registrarUsuario = async (req, res) => {
  try {
    const { nombre_usuario, correo_usuario, telefono, direccion, contraseña, id_rol } = req.body;

    // Validaciones
    if (!nombre_usuario || !correo_usuario || !contraseña || !id_rol) {
      return res.status(400).json({
        mensaje: 'Faltan campos obligatorios',
        campos_requeridos: ['nombre_usuario', 'correo_usuario', 'contraseña', 'id_rol']
      });
    }

    if (!esSoloLetrasNombre(nombre_usuario)) {
      return res.status(400).json({
        mensaje: 'El nombre de usuario solo debe contener letras y espacios'
      });
    }

    if (!esCorreoConDominioValido(correo_usuario)) {
      return res.status(400).json({
        mensaje:
          'El correo debe incluir @ y un dominio válido (ej. usuario@empresa.com)'
      });
    }

    if (telefono != null && String(telefono).trim() !== '' && !esTelefonoColombiaValido(telefono)) {
      return res.status(400).json({
        mensaje: 'El teléfono debe tener entre 7 y 10 dígitos'
      });
    }

    const polReg = validarPoliticaContraseña(contraseña);
    if (!polReg.valida) {
      return res.status(400).json({ mensaje: polReg.mensaje });
    }

    // Verificar si el correo ya existe
    const usuarioExistente = await Usuario.findOne({
      where: { correo_usuario }
    });

    if (usuarioExistente) {
      return res.status(409).json({
        mensaje: 'El correo electrónico ya está registrado'
      });
    }

    // Verificar si el rol existe
    const rolExiste = await Rol.findByPk(id_rol);
    if (!rolExiste) {
      return res.status(404).json({
        mensaje: 'El rol especificado no existe'
      });
    }

    // Crear usuario
    const nuevoUsuario = await Usuario.create({
      nombre_usuario,
      correo_usuario,
      correo_verificado: false,
      telefono: telefono || null,
      direccion: direccion || null,
      contraseña,
      id_rol
    });

    // Obtener usuario con rol
    const usuarioCompleto = await Usuario.findByPk(nuevoUsuario.id_usuario, {
      include: [{
        model: Rol,
        as: 'rol',
        attributes: ['id_rol', 'nombre_rol', 'modulos_menu'],
        include: [{
          model: Permiso,
          as: 'Permisos',
          through: { attributes: [] },
          attributes: ['id_permiso', 'nombre_permiso', 'descripcion']
        }]
      }]
    });

    // Generar token
    const token = generarToken(usuarioCompleto);

    res.status(201).json({
      mensaje: 'Usuario registrado correctamente',
      usuario: serializarUsuarioCliente(usuarioCompleto),
      token
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al registrar usuario',
      error: error.message
    });
  }
};

// INICIO DE SESIÓN
export const iniciarSesion = async (req, res) => {
  try {
    const { correo_usuario, contraseña } = req.body;

    // Validaciones
    if (!correo_usuario || !contraseña) {
      return res.status(400).json({
        mensaje: 'Correo y contraseña son obligatorios'
      });
    }

    if (!esCorreoConDominioValido(correo_usuario)) {
      return res.status(400).json({
        mensaje:
          'Ingrese un correo válido con @ y dominio (ej. usuario@empresa.com)'
      });
    }

    // Buscar usuario con rol
    const usuario = await Usuario.findOne({
      where: { correo_usuario },
      include: [{
        model: Rol,
        as: 'rol',
        attributes: ['id_rol', 'nombre_rol', 'modulos_menu'],
        include: [{
          model: Permiso,
          as: 'Permisos',
          through: { attributes: [] },
          attributes: ['id_permiso', 'nombre_permiso', 'descripcion']
        }]
      }]
    });

    if (!usuario) {
      return res.status(401).json({
        mensaje: 'Credenciales inválidas'
      });
    }

    // Validar contraseña
    const contraseñaValida = await usuario.validarContraseña(contraseña);
    if (!contraseñaValida) {
      return res.status(401).json({
        mensaje: 'Credenciales inválidas'
      });
    }

    if (String(usuario.estado || 'activo').toLowerCase() !== 'activo') {
      return res.status(403).json({
        mensaje: 'Esta cuenta está inhabilitada. Contacte al administrador.'
      });
    }

    // Generar token
    const token = generarToken(usuario);

    res.json({
      mensaje: 'Inicio de sesión exitoso',
      usuario: serializarUsuarioCliente(usuario),
      token
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al iniciar sesión',
      error: error.message
    });
  }
};

/** Comprueba que la contraseña enviada coincide con la del usuario de la sesión (bloqueo de pantalla). */
export const verificarContrasenaSesion = async (req, res) => {
  try {
    const { contraseña } = req.body;
    if (contraseña == null || String(contraseña).trim() === '') {
      return res.status(400).json({
        mensaje: 'Indique su contraseña'
      });
    }

    const usuario = await Usuario.findByPk(req.usuario.id_usuario, {
      attributes: ['id_usuario', 'contraseña']
    });

    if (!usuario) {
      return res.status(404).json({
        mensaje: 'Usuario no encontrado'
      });
    }

    const ok = await usuario.validarContraseña(contraseña);
    if (!ok) {
      return res.status(401).json({
        mensaje: 'Contraseña incorrecta'
      });
    }

    res.json({ ok: true, mensaje: 'Contraseña verificada' });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al verificar la contraseña',
      error: error.message
    });
  }
};

// VERIFICAR TOKEN (para validar si el token es válido)
export const verificarToken = async (req, res) => {
  try {
    const usuario = await Usuario.findByPk(req.usuario.id_usuario, {
      include: [{
        model: Rol,
        as: 'rol',
        attributes: ['id_rol', 'nombre_rol', 'modulos_menu'],
        include: [{
          model: Permiso,
          as: 'Permisos',
          through: { attributes: [] },
          attributes: ['id_permiso', 'nombre_permiso', 'descripcion']
        }]
      }]
    });

    if (!usuario) {
      return res.status(404).json({
        mensaje: 'Usuario no encontrado'
      });
    }

    res.json({
      usuario: serializarUsuarioCliente(usuario)
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al verificar token',
      error: error.message
    });
  }
};

const MENSAJE_SOLICITUD_RECUPERACION =
  'Si el correo está registrado y verificado, se registrará su solicitud. Un administrador le asignará una nueva contraseña.';

export const solicitudRecuperacionClave = async (req, res) => {
  try {
    const { correo_usuario } = req.body;
    if (!correo_usuario || String(correo_usuario).trim() === '') {
      return res.status(400).json({
        mensaje: 'Indique su correo electrónico'
      });
    }
    const correo = String(correo_usuario).trim();
    if (!esCorreoConDominioValido(correo)) {
      return res.status(400).json({
        mensaje:
          'Ingrese un correo válido con @ y dominio (ej. usuario@empresa.com)'
      });
    }

    const usuario = await Usuario.findOne({
      where: { correo_usuario: correo },
      attributes: ['id_usuario', 'correo_verificado']
    });

    if (usuario && usuario.correo_verificado) {
      await insertarSolicitudSiNoHayPendiente(usuario.id_usuario);
    }

    res.json({ mensaje: MENSAJE_SOLICITUD_RECUPERACION });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al registrar la solicitud',
      error: error.message
    });
  }
};

const MINUTOS_CODIGO_RECUPERACION = 15;

function generarCodigoSeisDigitos() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

export const enviarCodigoRecuperacionContrasena = async (req, res) => {
  try {
    const { correo_usuario } = req.body;
    if (!correo_usuario || String(correo_usuario).trim() === '') {
      return res.status(400).json({
        mensaje: 'Indique su correo electrónico'
      });
    }
    const correo = String(correo_usuario).trim();
    if (!esCorreoConDominioValido(correo)) {
      return res.status(400).json({
        mensaje:
          'Ingrese un correo válido con @ y dominio (ej. usuario@empresa.com)'
      });
    }

    const usuario = await buscarUsuarioEnTablaUsuarios(correo);

    if (!usuario) {
      return res.status(404).json({
        mensaje: MSJ_CORREO_NO_USUARIO_REGISTRADO
      });
    }

    await invalidarCodigosActivosUsuario(usuario.id_usuario);
    const codigo = generarCodigoSeisDigitos();
    const expira_en = new Date(
      Date.now() + MINUTOS_CODIGO_RECUPERACION * 60 * 1000
    );
    let id_codigo;
    try {
      id_codigo = await insertarCodigo(usuario.id_usuario, codigo, expira_en);
      const canal = await enviarCorreoConCodigo(
        usuario.correo_usuario,
        codigo,
        usuario.nombre_usuario
      );
      const mensajeBase = `Código generado (válido ${MINUTOS_CODIGO_RECUPERACION} minutos).`;
      const mensaje =
        canal === 'consola'
          ? mensajeBase
          : `${mensajeBase} Revise su bandeja de entrada y la carpeta spam. Con Gmail use una contraseña de aplicación y smtp.gmail.com puerto 587.`;
      return res.json({ mensaje, envio_por: canal });
    } catch (e) {
      if (id_codigo) {
        await eliminarCodigoPorId(id_codigo);
      }
      if (e.code === 'MAIL_NOT_CONFIGURED') {
        return res.status(503).json({
          mensaje:
            'En producción debe configurar el correo: MAIL_HOST, MAIL_USER y MAIL_PASS en el servidor. En local, no defina NODE_ENV=production o use correo real con SMTP.'
        });
      }
      console.error('[enviarCodigoRecuperacionContrasena]', e.message);
      return res.status(500).json({
        mensaje:
          'No se pudo enviar el correo. Compruebe la configuración SMTP o intente más tarde.'
      });
    }
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al generar el código de recuperación',
      error: error.message
    });
  }
};

export const verificarCodigoRecuperacionContrasena = async (req, res) => {
  try {
    const { correo_usuario, codigo } = req.body;

    if (!correo_usuario || String(correo_usuario).trim() === '') {
      return res.status(400).json({ mensaje: 'Indique su correo electrónico' });
    }
    const correo = String(correo_usuario).trim();
    if (!esCorreoConDominioValido(correo)) {
      return res.status(400).json({
        mensaje:
          'Ingrese un correo válido con @ y dominio (ej. usuario@empresa.com)'
      });
    }

    const codigoNorm = String(codigo ?? '').replace(/\D/g, '').slice(0, 6);
    if (codigoNorm.length !== 6) {
      return res.status(400).json({
        mensaje: 'El código debe tener 6 dígitos'
      });
    }

    const resumenUsuario = await buscarUsuarioEnTablaUsuarios(correo);
    if (!resumenUsuario) {
      return res.status(404).json({
        mensaje: MSJ_CORREO_NO_USUARIO_REGISTRADO
      });
    }

    const ok = await codigoRecuperacionValido(resumenUsuario.id_usuario, codigoNorm);
    if (!ok) {
      return res.status(400).json({
        mensaje: 'Código incorrecto o vencido. Verifique e intente de nuevo o solicite un código nuevo.'
      });
    }

    res.json({
      mensaje: 'Código verificado. Puede establecer su nueva contraseña.'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al verificar el código',
      error: error.message
    });
  }
};

export const restablecerContrasenaConCodigo = async (req, res) => {
  try {
    const {
      correo_usuario,
      codigo,
      contraseña_nueva,
      contraseña_confirmacion
    } = req.body;

    if (!correo_usuario || String(correo_usuario).trim() === '') {
      return res.status(400).json({ mensaje: 'Indique su correo electrónico' });
    }
    const correo = String(correo_usuario).trim();
    if (!esCorreoConDominioValido(correo)) {
      return res.status(400).json({
        mensaje:
          'Ingrese un correo válido con @ y dominio (ej. usuario@empresa.com)'
      });
    }

    const codigoNorm = String(codigo ?? '').replace(/\D/g, '').slice(0, 6);
    if (codigoNorm.length !== 6) {
      return res.status(400).json({
        mensaje: 'El código debe tener 6 dígitos'
      });
    }

    if (!contraseña_nueva || !contraseña_confirmacion) {
      return res.status(400).json({
        mensaje: 'Escriba la nueva contraseña y su confirmación'
      });
    }
    if (contraseña_nueva !== contraseña_confirmacion) {
      return res.status(400).json({
        mensaje: 'La contraseña y la confirmación no coinciden'
      });
    }
    const polRec = validarPoliticaContraseña(contraseña_nueva);
    if (!polRec.valida) {
      return res.status(400).json({ mensaje: polRec.mensaje });
    }

    const resumenUsuario = await buscarUsuarioEnTablaUsuarios(correo);
    if (!resumenUsuario) {
      return res.status(404).json({
        mensaje: MSJ_CORREO_NO_USUARIO_REGISTRADO
      });
    }

    const usuarioRow = await Usuario.findByPk(resumenUsuario.id_usuario);
    if (!usuarioRow) {
      return res.status(404).json({
        mensaje: MSJ_CORREO_NO_USUARIO_REGISTRADO
      });
    }

    const consumido = await consumirCodigoValido(usuarioRow.id_usuario, codigoNorm);
    if (!consumido) {
      return res.status(400).json({
        mensaje: 'Código incorrecto o vencido. Solicite un código nuevo.'
      });
    }

    usuarioRow.contraseña = contraseña_nueva;
    await usuarioRow.save();

    res.json({
      mensaje: 'Contraseña actualizada correctamente. Ya puede iniciar sesión.'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al restablecer la contraseña',
      error: error.message
    });
  }
};

