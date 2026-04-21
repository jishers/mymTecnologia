import crypto from 'crypto';
import { Op, UniqueConstraintError, ValidationError } from 'sequelize';
import Usuario from '../models/usuarios.model.js';
import Rol from '../models/roles.model.js';
import Permiso from '../models/permisos.model.js';
import {
  esCorreoConDominioValido,
  esSoloLetrasNombre,
  esTelefonoColombiaValido
} from '../utils/validacionesColombia.js';
import { serializarUsuarioCliente } from '../utils/serializarUsuario.js';
import {
  listarSolicitudesPendientes,
  obtenerSolicitudPendientePorId,
  marcarSolicitudAtendida
} from '../models/solicitudesRecuperacion.model.js';
import { generarContraseñaTemporal } from '../utils/generarContraseñaTemporal.js';
import { validarPoliticaContraseña } from '../utils/politicaContraseña.js';
import {
  invalidarPendientesCorreo,
  insertarPendiente,
  eliminarPendientePorId,
  obtenerPendienteValido,
  marcarPendienteUsado
} from '../models/pendientesAltaUsuario.model.js';
import { enviarCodigoVerificacionAltaUsuario as enviarCorreoAltaUsuario } from '../services/mail.service.js';

const MINUTOS_VERIF_ALTA_USUARIO = 15;

/** Evita '' en UNIQUE (telefono): varios NULL sí permitidos, varias cadena vacía no. */
function normalizarOpcionalTexto(v) {
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function generarCodigoSeisDigitos() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

function validarCuerpoSolicitudAltaUsuario(body, { exigirConfirmacion }) {
  const nombre_usuario =
    body.nombre_usuario != null ? String(body.nombre_usuario).trim() : '';
  const correo_usuario =
    body.correo_usuario != null ? String(body.correo_usuario).trim() : '';
  const contraseña = body.contraseña != null ? String(body.contraseña) : '';
  const contraseña_confirmacion =
    body.contraseña_confirmacion != null ? String(body.contraseña_confirmacion) : '';
  const id_rol = body.id_rol;
  const telefono =
    body.telefono != null && String(body.telefono).trim() !== ''
      ? String(body.telefono).trim()
      : null;
  const direccion =
    body.direccion != null && String(body.direccion).trim() !== ''
      ? String(body.direccion).trim()
      : null;

  if (!nombre_usuario || !correo_usuario || !contraseña || id_rol == null || id_rol === '') {
    return {
      error: {
        status: 400,
        json: {
          mensaje: 'Faltan campos obligatorios',
          campos_requeridos: [
            'nombre_usuario',
            'correo_usuario',
            'contraseña',
            'contraseña_confirmacion',
            'id_rol'
          ]
        }
      }
    };
  }
  if (exigirConfirmacion && contraseña !== contraseña_confirmacion) {
    return {
      error: {
        status: 400,
        json: { mensaje: 'La contraseña y la confirmación no coinciden' }
      }
    };
  }
  const pol = validarPoliticaContraseña(contraseña);
  if (!pol.valida) {
    return {
      error: {
        status: 400,
        json: { mensaje: pol.mensaje }
      }
    };
  }
  if (!esSoloLetrasNombre(nombre_usuario)) {
    return {
      error: {
        status: 400,
        json: {
          mensaje: 'El nombre de usuario solo debe contener letras y espacios'
        }
      }
    };
  }
  if (!esCorreoConDominioValido(correo_usuario)) {
    return {
      error: {
        status: 400,
        json: {
          mensaje:
            'El correo debe incluir @ y un dominio válido (ej. usuario@empresa.com)'
        }
      }
    };
  }
  if (telefono != null && !esTelefonoColombiaValido(telefono)) {
    return {
      error: {
        status: 400,
        json: { mensaje: 'El teléfono debe tener entre 7 y 10 dígitos' }
      }
    };
  }

  const idRolNum = Number(id_rol);
  if (!Number.isFinite(idRolNum)) {
    return { error: { status: 400, json: { mensaje: 'Rol no válido' } } };
  }

  return {
    datos: {
      nombre_usuario,
      correo_usuario,
      contraseña,
      id_rol: idRolNum,
      telefono,
      direccion
    }
  };
}

// LISTAR USUARIOS (filtros opcionales: buscar, solo_mios, id_rol)
export const listarUsuarios = async (req, res) => {
  try {
    const buscar =
      req.query.buscar != null && String(req.query.buscar).trim() !== ''
        ? String(req.query.buscar).trim()
        : '';
    const soloMios =
      req.query.solo_mios === '1' ||
      req.query.solo_mios === 'true' ||
      req.query.solo_mios === 'yes';
    const idRolRaw = req.query.id_rol;
    const idRolFiltro =
      idRolRaw != null && String(idRolRaw).trim() !== ''
        ? parseInt(String(idRolRaw), 10)
        : null;

    const andParts = [];
    if (soloMios) {
      andParts.push({ id_usuario_creador: req.usuario.id_usuario });
    }
    if (Number.isFinite(idRolFiltro) && idRolFiltro > 0) {
      andParts.push({ id_rol: idRolFiltro });
    }
    if (buscar) {
      const term = `%${buscar}%`;
      const rolesMatch = await Rol.findAll({
        where: { nombre_rol: { [Op.like]: term } },
        attributes: ['id_rol']
      });
      const idsPorNombreRol = rolesMatch.map((r) => r.id_rol);
      const orCond = [
        { nombre_usuario: { [Op.like]: term } },
        { correo_usuario: { [Op.like]: term } },
        { telefono: { [Op.like]: term } }
      ];
      if (idsPorNombreRol.length > 0) {
        orCond.push({ id_rol: { [Op.in]: idsPorNombreRol } });
      }
      andParts.push({ [Op.or]: orCond });
    }

    const where = andParts.length > 0 ? { [Op.and]: andParts } : {};

    const usuarios = await Usuario.findAll({
      where,
      include: [
        {
          model: Rol,
          as: 'rol',
          attributes: ['id_rol', 'nombre_rol', 'modulos_menu']
        },
        {
          model: Usuario,
          as: 'usuario_creador',
          attributes: ['id_usuario', 'nombre_usuario'],
          required: false
        }
      ],
      attributes: {
        exclude: ['contraseña']
      },
      order: [['id_usuario', 'ASC']]
    });

    res.json(usuarios);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener usuarios',
      error: error.message
    });
  }
};

/** Totales globales por estado (pestañas Activos / Inhabilitados), sin filtros de listado */
export const conteosEstadoUsuarios = async (req, res) => {
  try {
    const total = await Usuario.count();
    const inactivos = await Usuario.count({ where: { estado: 'inactivo' } });
    const activos = Math.max(0, total - inactivos);
    res.json({ activos, inactivos });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener conteos de usuarios',
      error: error.message
    });
  }
};

const includeUsuarioConPermisos = {
  model: Rol,
  as: 'rol',
  attributes: ['id_rol', 'nombre_rol', 'modulos_menu'],
  include: [{
    model: Permiso,
    as: 'Permisos',
    through: { attributes: [] },
    attributes: ['id_permiso', 'nombre_permiso', 'descripcion']
  }]
};

async function cargarUsuarioSerializado(id) {
  const u = await Usuario.findByPk(id, {
    include: [includeUsuarioConPermisos],
    attributes: { exclude: ['contraseña'] }
  });
  return u ? serializarUsuarioCliente(u) : null;
}

export const solicitarAltaUsuarioConVerificacion = async (req, res) => {
  try {
    const v = validarCuerpoSolicitudAltaUsuario(req.body, { exigirConfirmacion: true });
    if (v.error) {
      return res.status(v.error.status).json(v.error.json);
    }
    const { datos } = v;

    const duplicado = await Usuario.findOne({
      where: { correo_usuario: datos.correo_usuario }
    });
    if (duplicado) {
      return res.status(409).json({
        mensaje: 'El correo electrónico ya está registrado'
      });
    }

    const rolDestino = await Rol.findByPk(datos.id_rol);
    if (!rolDestino) {
      return res.status(404).json({ mensaje: 'El rol especificado no existe' });
    }
    if (rolDestino.nombre_rol === 'Cliente') {
      return res.status(400).json({
        mensaje:
          'Las cuentas tipo Cliente se registran desde el formulario público de registro'
      });
    }
    if (rolDestino.nombre_rol === 'Administrador') {
      return res.status(400).json({
        mensaje:
          'No puede asignar el rol Administrador en el alta de un usuario nuevo. Solo puede existir una cuenta administradora.'
      });
    }

    await invalidarPendientesCorreo(datos.correo_usuario);
    const codigo = generarCodigoSeisDigitos();
    const expira_en = new Date(
      Date.now() + MINUTOS_VERIF_ALTA_USUARIO * 60 * 1000
    );
    const payload = {
      nombre_usuario: datos.nombre_usuario,
      contraseña: datos.contraseña,
      id_rol: datos.id_rol,
      telefono: normalizarOpcionalTexto(datos.telefono),
      direccion: normalizarOpcionalTexto(datos.direccion)
    };

    let id_pendiente;
    try {
      id_pendiente = await insertarPendiente({
        correo_usuario: datos.correo_usuario,
        codigo,
        expira_en,
        id_admin_solicito: req.usuario.id_usuario,
        payload_json: JSON.stringify(payload)
      });
      const canal = await enviarCorreoAltaUsuario(
        datos.correo_usuario,
        codigo,
        datos.nombre_usuario
      );
      const mensajeBase = `Código de verificación generado (válido ${MINUTOS_VERIF_ALTA_USUARIO} minutos).`;
      const mensaje =
        canal === 'consola' ? mensajeBase : `${mensajeBase} Revise la bandeja del correo indicado.`;
      // No incluir el código en la respuesta JSON: queda solo en consola (mail.service) o en el correo (SMTP).
      const respuesta = { mensaje, envio_por: canal };
      return res.json(respuesta);
    } catch (e) {
      if (id_pendiente) {
        await eliminarPendientePorId(id_pendiente);
      }
      if (e.code === 'MAIL_NOT_CONFIGURED') {
        return res.status(503).json({
          mensaje:
            'Configure el envío de correo (MAIL_HOST, MAIL_USER, MAIL_PASS) o ejecute el backend sin NODE_ENV=production para pruebas en consola.'
        });
      }
      console.error('[solicitarAltaUsuarioConVerificacion]', e.message);
      return res.status(500).json({
        mensaje: 'No se pudo enviar el correo de verificación. Intente más tarde.'
      });
    }
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al solicitar verificación',
      error: error.message
    });
  }
};

export const confirmarAltaUsuarioConVerificacion = async (req, res) => {
  try {
    const correo =
      req.body.correo_usuario != null ? String(req.body.correo_usuario).trim() : '';
    const codigoNorm = String(req.body.codigo ?? '')
      .replace(/\D/g, '')
      .slice(0, 6);

    if (!correo || !esCorreoConDominioValido(correo)) {
      return res.status(400).json({
        mensaje: 'Indique el correo con el que solicitó el código'
      });
    }
    if (codigoNorm.length !== 6) {
      return res.status(400).json({ mensaje: 'El código debe tener 6 dígitos' });
    }

    const pend = await obtenerPendienteValido(correo, codigoNorm);
    if (!pend) {
      return res.status(400).json({
        mensaje:
          'Código incorrecto o vencido. Vuelva al paso anterior y solicite un código nuevo.'
      });
    }

    let payload;
    try {
      payload =
        typeof pend.payload_json === 'string'
          ? JSON.parse(pend.payload_json)
          : pend.payload_json;
    } catch (_e) {
      return res.status(500).json({ mensaje: 'Error al leer los datos del alta pendiente' });
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      !payload.nombre_usuario ||
      !payload.contraseña ||
      payload.id_rol == null ||
      payload.id_rol === ''
    ) {
      return res.status(400).json({
        mensaje:
          'Los datos del alta están incompletos. Solicite un nuevo código desde el paso anterior.'
      });
    }

    const idRolNum = Number(payload.id_rol);
    if (!Number.isFinite(idRolNum) || idRolNum < 1) {
      return res.status(400).json({
        mensaje: 'El rol guardado en el alta no es válido. Solicite un nuevo código.'
      });
    }

    const duplicado = await Usuario.findOne({ where: { correo_usuario: correo } });
    if (duplicado) {
      await marcarPendienteUsado(pend.id_pendiente);
      return res.status(409).json({
        mensaje: 'El correo ya está registrado.'
      });
    }

    const rolDestino = await Rol.findByPk(idRolNum);
    if (!rolDestino || rolDestino.nombre_rol === 'Cliente') {
      await marcarPendienteUsado(pend.id_pendiente);
      return res.status(400).json({
        mensaje: 'El rol del alta ya no es válido. Solicite un nuevo código.'
      });
    }
    if (rolDestino.nombre_rol === 'Administrador') {
      await marcarPendienteUsado(pend.id_pendiente);
      return res.status(400).json({
        mensaje:
          'No puede confirmar el alta con rol Administrador. Solicite un nuevo código con otro rol.'
      });
    }

    const polAlta = validarPoliticaContraseña(payload.contraseña);
    if (!polAlta.valida) {
      return res.status(400).json({
        mensaje: `${polAlta.mensaje} Solicite un nuevo código y defina otra contraseña.`
      });
    }

    const idCreador =
      pend.id_admin_solicito != null ? Number(pend.id_admin_solicito) : null;

    const nuevoUsuario = await Usuario.create({
      nombre_usuario: String(payload.nombre_usuario).trim(),
      correo_usuario: correo,
      correo_verificado: true,
      telefono: normalizarOpcionalTexto(payload.telefono),
      direccion: normalizarOpcionalTexto(payload.direccion),
      contraseña: payload.contraseña,
      id_rol: idRolNum,
      modulos_permitidos: null,
      id_usuario_creador:
        Number.isFinite(idCreador) && idCreador > 0 ? idCreador : null
    });

    await marcarPendienteUsado(pend.id_pendiente);

    const serializado = await cargarUsuarioSerializado(nuevoUsuario.id_usuario);

    res.status(201).json({
      mensaje:
        'Usuario creado correctamente. El correo quedó verificado al confirmar el código.',
      usuario: serializado
    });
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      const campo = error.errors?.[0]?.path;
      if (campo === 'correo_usuario') {
        return res.status(409).json({ mensaje: 'El correo ya está registrado.' });
      }
      if (campo === 'telefono') {
        return res.status(409).json({
          mensaje:
            'Ese número de teléfono ya está asignado a otro usuario. Use otro número o déjelo vacío.'
        });
      }
      return res.status(409).json({
        mensaje: 'Ya existe un registro con esos datos.',
        detalle: error.message
      });
    }
    if (error instanceof ValidationError) {
      const msg = error.errors?.map((e) => e.message).join(' ') || error.message;
      return res.status(400).json({ mensaje: msg });
    }
    console.error('[confirmarAltaUsuarioConVerificacion]', error);
    res.status(500).json({
      mensaje: 'Error al confirmar el alta de usuario',
      error: error.message
    });
  }
};

// OBTENER USUARIO POR ID
export const obtenerUsuario = async (req, res) => {
  try {
    const { id } = req.params;

    const usuario = await Usuario.findByPk(id, {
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
      }],
      attributes: {
        exclude: ['contraseña']
      }
    });

    if (!usuario) {
      return res.status(404).json({
        mensaje: 'Usuario no encontrado'
      });
    }

    res.json(usuario);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener usuario',
      error: error.message
    });
  }
};

async function solicitanteEsAdministrador(req) {
  const u = await Usuario.findByPk(req.usuario.id_usuario, {
    include: [{
      model: Rol,
      as: 'rol',
      attributes: ['nombre_rol']
    }]
  });
  return u?.rol?.nombre_rol === 'Administrador';
}

// ACTUALIZAR USUARIO
export const actualizarUsuario = async (req, res) => {
  try {
    const { id } = req.params;
    const { nombre_usuario, telefono, direccion, id_rol, correo_verificado, estado } =
      req.body;

    const usuario = await Usuario.findByPk(id);

    if (!usuario) {
      return res.status(404).json({
        mensaje: 'Usuario no encontrado'
      });
    }

    if (correo_verificado !== undefined) {
      const esAdmin = await solicitanteEsAdministrador(req);
      if (!esAdmin) {
        return res.status(403).json({
          mensaje: 'Solo un administrador puede marcar el correo como verificado'
        });
      }
      usuario.correo_verificado = Boolean(correo_verificado);
    }

    if (estado !== undefined && estado !== null) {
      const esAdmin = await solicitanteEsAdministrador(req);
      if (!esAdmin) {
        return res.status(403).json({
          mensaje: 'Solo un administrador puede activar o inhabilitar cuentas'
        });
      }
      const e = String(estado).toLowerCase();
      if (e !== 'activo' && e !== 'inactivo') {
        return res.status(400).json({
          mensaje: 'El estado debe ser activo o inactivo'
        });
      }
      if (Number(id) === req.usuario.id_usuario && e === 'inactivo') {
        return res.status(400).json({
          mensaje: 'No puede inhabilitar su propia cuenta'
        });
      }
      usuario.estado = e === 'inactivo' ? 'inactivo' : 'activo';
    }

    // Verificar si se está cambiando el rol
    let rolExiste = null;
    if (id_rol) {
      rolExiste = await Rol.findByPk(id_rol);
      if (!rolExiste) {
        return res.status(404).json({
          mensaje: 'El rol especificado no existe'
        });
      }
    }

    if (
      id_rol &&
      usuario.id_rol !== Number(id_rol) &&
      rolExiste?.nombre_rol === 'Administrador'
    ) {
      const rolActual = await Rol.findByPk(usuario.id_rol);
      const yaEraAdministrador = rolActual?.nombre_rol === 'Administrador';
      if (!yaEraAdministrador) {
        const hayOtroAdministrador = await Usuario.count({
          where: {
            id_rol: rolExiste.id_rol,
            id_usuario: { [Op.ne]: usuario.id_usuario }
          }
        });
        if (hayOtroAdministrador >= 1) {
          return res.status(400).json({
            mensaje:
              'Ya existe un usuario con rol Administrador. No puede asignar otro.'
          });
        }
      }
    }

    if (nombre_usuario !== undefined && nombre_usuario !== null && String(nombre_usuario).trim() !== '') {
      if (!esSoloLetrasNombre(nombre_usuario)) {
        return res.status(400).json({
          mensaje: 'El nombre de usuario solo debe contener letras y espacios'
        });
      }
    }

    if (telefono !== undefined && telefono !== null && String(telefono).trim() !== '' && !esTelefonoColombiaValido(telefono)) {
      return res.status(400).json({
        mensaje: 'El teléfono debe tener entre 7 y 10 dígitos'
      });
    }

    // Actualizar campos
    if (nombre_usuario) usuario.nombre_usuario = nombre_usuario;
    if (telefono !== undefined) usuario.telefono = telefono;
    if (direccion !== undefined) usuario.direccion = direccion;
    if (id_rol && usuario.id_rol !== Number(id_rol)) {
      usuario.id_rol = id_rol;
      usuario.modulos_permitidos = null;
    }

    await usuario.save();

    const serializado = await cargarUsuarioSerializado(id);

    res.json({
      mensaje: 'Usuario actualizado correctamente',
      usuario: serializado
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al actualizar usuario',
      error: error.message
    });
  }
};

// ELIMINAR USUARIO
export const eliminarUsuario = async (req, res) => {
  try {
    const { id } = req.params;

    const usuario = await Usuario.findByPk(id);

    if (!usuario) {
      return res.status(404).json({
        mensaje: 'Usuario no encontrado'
      });
    }

    await usuario.destroy();

    res.json({
      mensaje: 'Usuario eliminado correctamente'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al eliminar usuario',
      error: error.message
    });
  }
};

// CAMBIAR CONTRASEÑA
export const cambiarContraseña = async (req, res) => {
  try {
    const { id } = req.params;
    const { contraseña_actual, contraseña_nueva } = req.body;

    if (!contraseña_actual || !contraseña_nueva) {
      return res.status(400).json({
        mensaje: 'Contraseña actual y nueva contraseña son obligatorias'
      });
    }

    const usuario = await Usuario.findByPk(id);

    if (!usuario) {
      return res.status(404).json({
        mensaje: 'Usuario no encontrado'
      });
    }

    // Validar contraseña actual
    const contraseñaValida = await usuario.validarContraseña(contraseña_actual);
    if (!contraseñaValida) {
      return res.status(401).json({
        mensaje: 'La contraseña actual es incorrecta'
      });
    }

    const pol = validarPoliticaContraseña(contraseña_nueva);
    if (!pol.valida) {
      return res.status(400).json({ mensaje: pol.mensaje });
    }

    // Actualizar contraseña (el hook se encargará de encriptarla)
    usuario.contraseña = contraseña_nueva;
    await usuario.save();

    res.json({
      mensaje: 'Contraseña actualizada correctamente'
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al cambiar contraseña',
      error: error.message
    });
  }
};

export const listarSolicitudesRecuperacionPendientes = async (req, res) => {
  try {
    const lista = await listarSolicitudesPendientes();
    res.json(lista);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al listar solicitudes',
      error: error.message
    });
  }
};

export const atenderSolicitudRecuperacion = async (req, res) => {
  try {
    const idSolicitud = Number(req.params.idSolicitud);
    if (!Number.isFinite(idSolicitud) || idSolicitud < 1) {
      return res.status(400).json({ mensaje: 'Solicitud no válida' });
    }

    const solicitud = await obtenerSolicitudPendientePorId(idSolicitud);
    if (!solicitud) {
      return res.status(404).json({
        mensaje: 'Solicitud no encontrada o ya atendida'
      });
    }

    const usuario = await Usuario.findByPk(solicitud.id_usuario);
    if (!usuario) {
      return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    }

    const clavePlana = generarContraseñaTemporal(12);
    usuario.contraseña = clavePlana;
    await usuario.save();

    const ok = await marcarSolicitudAtendida(idSolicitud, req.usuario.id_usuario);
    if (!ok) {
      return res.status(409).json({
        mensaje: 'No se pudo cerrar la solicitud; intente de nuevo'
      });
    }

    const serializado = await cargarUsuarioSerializado(usuario.id_usuario);

    res.json({
      mensaje:
        'Contraseña restablecida. Comuníquela al usuario por un canal seguro.',
      contraseña_temporal: clavePlana,
      usuario: serializado
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al atender la solicitud',
      error: error.message
    });
  }
};

export const restablecerClaveAdmin = async (req, res) => {
  try {
    const idUsuario = Number(req.params.id);
    if (!Number.isFinite(idUsuario) || idUsuario < 1) {
      return res.status(400).json({ mensaje: 'Usuario no válido' });
    }

    const usuario = await Usuario.findByPk(idUsuario);
    if (!usuario) {
      return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    }

    const clavePlana = generarContraseñaTemporal(12);
    usuario.contraseña = clavePlana;
    await usuario.save();

    const serializado = await cargarUsuarioSerializado(usuario.id_usuario);

    res.json({
      mensaje:
        'Contraseña restablecida. Comuníquela al usuario por un canal seguro.',
      contraseña_temporal: clavePlana,
      usuario: serializado
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al restablecer la contraseña',
      error: error.message
    });
  }
};

