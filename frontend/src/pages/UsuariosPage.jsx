import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth, getStoredToken } from '../context/AuthContext.jsx';
import {
  MODULOS_ASIGNABLES,
  MODULOS_VISTA_CLIENTE
} from '../constants/modulosNav.js';
import { soloDigitos } from '../utils/validacionesColombia.js';
import {
  TEXTO_REQUISITOS_CONTRASEÑA,
  validarPoliticaContraseña
} from '../utils/politicaContraseña.js';
import { CampoContraseñaConVisibilidad } from '../components/CampoContraseñaConVisibilidad.jsx';
import { CampoTextoConValidacion } from '../components/CampoTextoConValidacion.jsx';
import { MymModalHeaderTitle } from '../components/MymBrandLogo.jsx';
import {
  estadoCodigo6Digitos,
  estadoContraseñaPolitica,
  estadoCorreo,
  estadoConfirmarContraseña,
  estadoNombreUsuario,
  estadoTelefonoUsuario
} from '../utils/validacionVisualCampos.js';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';

const formUsuarioVacio = {
  nombre_usuario: '',
  correo_usuario: '',
  contraseña: '',
  contraseña_confirmacion: '',
  telefono: '',
  direccion: '',
  id_rol: '',
  correo_verificado: false
};

function modulosOpcionesParaNombreRol(nombreRol) {
  if (nombreRol === 'Cliente') return MODULOS_VISTA_CLIENTE;
  return MODULOS_ASIGNABLES;
}

function descripcionModulosRol(r) {
  if (!r) return '—';
  if (r.nombre_rol === 'Administrador') return 'Todos (administrador)';
  if (Array.isArray(r.modulos_menu) && r.modulos_menu.length > 0) {
    return r.modulos_menu.join(', ');
  }
  return 'Por defecto (sin lista guardada en el rol)';
}

function usuarioEstaActivo(u) {
  return String(u?.estado || 'activo').toLowerCase() !== 'inactivo';
}

function descripcionModulosUsuario(u) {
  const r = u.rol;
  const desdeRol = descripcionModulosRol(r);
  if (
    r &&
    r.nombre_rol !== 'Administrador' &&
    (!Array.isArray(r.modulos_menu) || r.modulos_menu.length === 0) &&
    Array.isArray(u.modulos_permitidos) &&
    u.modulos_permitidos.length > 0
  ) {
    return `${desdeRol} · legado usuario: ${u.modulos_permitidos.join(', ')}`;
  }
  return desdeRol;
}

export function UsuariosPage() {
  const { user } = useAuth();
  const [usuarios, setUsuarios] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalUsuarioOpen, setModalUsuarioOpen] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);
  const [formUsuario, setFormUsuario] = useState(formUsuarioVacio);

  const [panelRolesOpen, setPanelRolesOpen] = useState(false);
  const [modalRolOpen, setModalRolOpen] = useState(false);
  const [rolEditandoId, setRolEditandoId] = useState(null);
  const [formRol, setFormRol] = useState({
    nombre_rol: '',
    modulosSeleccionados: [...MODULOS_ASIGNABLES]
  });
  const [errorRol, setErrorRol] = useState('');
  const [solicitudesPendientes, setSolicitudesPendientes] = useState([]);
  const [modalClaveTemporal, setModalClaveTemporal] = useState({
    open: false,
    clave: '',
    detalle: ''
  });
  const [pasoAltaNuevoUsuario, setPasoAltaNuevoUsuario] = useState(1);
  const [codigoVerificacionAlta, setCodigoVerificacionAlta] = useState('');
  const [msgAltaUsuario, setMsgAltaUsuario] = useState('');
  const [canalEnvioAlta, setCanalEnvioAlta] = useState(null);
  const [filtroEstadoLista, setFiltroEstadoLista] = useState('activos');
  const [buscarUsuariosInput, setBuscarUsuariosInput] = useState('');
  const [buscarUsuariosDebounced, setBuscarUsuariosDebounced] = useState('');
  const [filtroRolLista, setFiltroRolLista] = useState('');
  const [conteosPestanasUsuarios, setConteosPestanasUsuarios] = useState({
    activos: 0,
    inhabilitados: 0
  });
  const [usuariosPage, setUsuariosPage] = useState(1);
  const [cambiandoEstadoId, setCambiandoEstadoId] = useState(null);
  const [selectedUsuariosIds, setSelectedUsuariosIds] = useState([]);
  const bulkEditQueueRef = useRef([]);

  const authHeaders = () => {
    const t = getStoredToken();
    return {
      'Content-Type': 'application/json',
      ...(t ? { Authorization: `Bearer ${t}` } : {})
    };
  };

  const cargarRoles = useCallback(async () => {
    try {
      const res = await fetch('/api/roles', { headers: authHeaders() });
      if (!res.ok) return;
      const data = await res.json();
      setRoles(Array.isArray(data) ? data : []);
    } catch (_e) {
      /* ignorar */
    }
  }, []);

  const cargarConteosEstado = useCallback(async () => {
    try {
      const res = await fetch('/api/usuarios/conteos-estado', { headers: authHeaders() });
      if (!res.ok) return;
      const d = await res.json().catch(() => ({}));
      setConteosPestanasUsuarios({
        activos: Number(d.activos) || 0,
        inhabilitados: Number(d.inactivos) || 0
      });
    } catch (_e) {
      /* silencioso */
    }
  }, []);

  const cargarUsuarios = useCallback(async (opts = {}) => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (buscarUsuariosDebounced.trim()) {
        params.set('buscar', buscarUsuariosDebounced.trim());
      }
      if (filtroRolLista) params.set('id_rol', filtroRolLista);
      const qs = params.toString();
      const res = await fetch(qs ? `/api/usuarios?${qs}` : '/api/usuarios', {
        headers: authHeaders()
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.mensaje || 'No se pudieron cargar los usuarios');
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setUsuarios(list);
      if (!opts.keepSelection) {
        setSelectedUsuariosIds([]);
      }
      void cargarConteosEstado();
      return list;
    } catch (e) {
      setError(e.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [buscarUsuariosDebounced, filtroRolLista, cargarConteosEstado]);

  const cargarSolicitudesRecuperacion = useCallback(async () => {
    try {
      const res = await fetch('/api/usuarios/solicitudes-recuperacion-pendientes', {
        headers: authHeaders()
      });
      if (!res.ok) return;
      const data = await res.json();
      setSolicitudesPendientes(Array.isArray(data) ? data : []);
    } catch (_e) {
      /* ignorar */
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(
      () => setBuscarUsuariosDebounced(buscarUsuariosInput.trim()),
      400
    );
    return () => clearTimeout(t);
  }, [buscarUsuariosInput]);

  useEffect(() => {
    if (user?.rol?.nombre_rol !== 'Administrador') return;
    cargarRoles();
    cargarSolicitudesRecuperacion();
  }, [user, cargarRoles, cargarSolicitudesRecuperacion]);

  useEffect(() => {
    if (user?.rol?.nombre_rol !== 'Administrador') return;
    void cargarUsuarios();
  }, [user, buscarUsuariosDebounced, filtroRolLista, cargarUsuarios]);

  useEffect(() => {
    setSelectedUsuariosIds([]);
  }, [filtroEstadoLista]);

  const rolesParaUsuario = useMemo(
    () => roles.filter((r) => r.nombre_rol !== 'Cliente'),
    [roles]
  );

  /** Usuario que se está editando en el modal (null = alta nueva). */
  const usuarioEdicionActual = useMemo(
    () =>
      editingUserId != null
        ? usuarios.find((u) => u.id_usuario === editingUserId) ?? null
        : null,
    [editingUserId, usuarios]
  );

  /**
   * En alta o edición de no-admin: no ofrecer Administrador (solo puede existir un administrador).
   * Si se edita al administrador, sí se muestra ese rol para no forzar otro.
   */
  const rolesElegiblesModal = useMemo(() => {
    const editaAdministradorActual =
      usuarioEdicionActual?.rol?.nombre_rol === 'Administrador';
    return rolesParaUsuario.filter(
      (r) => r.nombre_rol !== 'Administrador' || editaAdministradorActual
    );
  }, [rolesParaUsuario, usuarioEdicionActual]);

  const usuariosFiltrados = useMemo(() => {
    if (filtroEstadoLista === 'activos') return usuarios.filter((u) => usuarioEstaActivo(u));
    return usuarios.filter((u) => !usuarioEstaActivo(u));
  }, [usuarios, filtroEstadoLista]);

  const totalPagesUsuarios = Math.max(
    1,
    Math.ceil(usuariosFiltrados.length / MYM_PAGE_SIZE)
  );
  const usuariosPagina = useMemo(() => {
    const start = (usuariosPage - 1) * MYM_PAGE_SIZE;
    return usuariosFiltrados.slice(start, start + MYM_PAGE_SIZE);
  }, [usuariosFiltrados, usuariosPage]);

  useEffect(() => {
    setUsuariosPage(1);
  }, [filtroEstadoLista, buscarUsuariosDebounced, filtroRolLista]);

  useEffect(() => {
    if (usuariosPage > totalPagesUsuarios) setUsuariosPage(totalPagesUsuarios);
  }, [usuariosPage, totalPagesUsuarios]);

  const rolSeleccionado = useMemo(() => {
    if (!formUsuario.id_rol) return null;
    return roles.find((x) => x.id_rol === Number(formUsuario.id_rol)) ?? null;
  }, [roles, formUsuario.id_rol]);

  /** Opciones del desplegable de rol; si el rol asignado no está en la lista aplicable, se antepone */
  const rolesParaSelectModal = useMemo(() => {
    const idSel = formUsuario.id_rol !== '' && formUsuario.id_rol != null
      ? String(formUsuario.id_rol)
      : '';
    if (!idSel) return rolesElegiblesModal;
    const yaIncluido = rolesElegiblesModal.some((r) => String(r.id_rol) === idSel);
    if (yaIncluido) return rolesElegiblesModal;
    const elegido = roles.find((r) => String(r.id_rol) === idSel);
    return elegido ? [elegido, ...rolesElegiblesModal] : rolesElegiblesModal;
  }, [rolesElegiblesModal, formUsuario.id_rol, roles]);

  const resetEstadoAltaNuevoUsuario = () => {
    setPasoAltaNuevoUsuario(1);
    setCodigoVerificacionAlta('');
    setMsgAltaUsuario('');
    setCanalEnvioAlta(null);
  };

  const cerrarModalUsuario = () => {
    bulkEditQueueRef.current = [];
    setModalUsuarioOpen(false);
    resetEstadoAltaNuevoUsuario();
  };

  const idsSeleccionablesEnVista = useMemo(
    () =>
      usuariosPagina
        .filter((u) => u.id_usuario !== user?.id_usuario)
        .map((u) => u.id_usuario),
    [usuariosPagina, user?.id_usuario]
  );

  const toggleSelectUsuario = (idUsuario) => {
    setSelectedUsuariosIds((prev) =>
      prev.includes(idUsuario) ? prev.filter((x) => x !== idUsuario) : [...prev, idUsuario]
    );
  };

  const handleSelectAllUsuarios = () => {
    const ids = idsSeleccionablesEnVista;
    if (ids.length === 0) return;
    const allOn = ids.every((id) => selectedUsuariosIds.includes(id));
    if (allOn) {
      setSelectedUsuariosIds((prev) => prev.filter((id) => !ids.includes(id)));
    } else {
      setSelectedUsuariosIds((prev) => {
        const set = new Set([...prev, ...ids]);
        return [...set];
      });
    }
  };

  const toolbarEditar = () => {
    if (selectedUsuariosIds.length === 0) return;
    const ordered = usuariosFiltrados.filter((u) => selectedUsuariosIds.includes(u.id_usuario));
    const idsOrdenados = ordered.map((u) => u.id_usuario);
    if (idsOrdenados.length === 1) {
      const u = usuarios.find((x) => x.id_usuario === idsOrdenados[0]);
      if (u) abrirEditarUsuario(u, false);
      return;
    }
    bulkEditQueueRef.current = [...idsOrdenados];
    const first = usuarios.find((x) => x.id_usuario === bulkEditQueueRef.current[0]);
    if (first) abrirEditarUsuario(first, true);
  };

  const toolbarNuevaClave = () => {
    if (selectedUsuariosIds.length !== 1) return;
    const u = usuarios.find((x) => x.id_usuario === selectedUsuariosIds[0]);
    if (u) void restablecerClaveUsuario(u);
  };

  const toolbarInhabilitarSeleccionados = async () => {
    const targets = selectedUsuariosIds
      .map((id) => usuarios.find((u) => u.id_usuario === id))
      .filter((u) => u && u.id_usuario !== user?.id_usuario && usuarioEstaActivo(u));
    if (targets.length === 0) {
      setError('No hay usuarios activos seleccionables para inhabilitar.');
      return;
    }
    if (
      !window.confirm(
        `¿Inhabilitar ${targets.length} usuario(s)? No podrán iniciar sesión hasta reactivarlos.`
      )
    ) {
      return;
    }
    setError('');
    try {
      setLoading(true);
      for (const u of targets) {
        const res = await fetch(`/api/usuarios/${u.id_usuario}`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({ estado: 'inactivo' })
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.mensaje || 'Error al inhabilitar');
      }
      setSelectedUsuariosIds([]);
      await cargarUsuarios();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const toolbarReactivarSeleccionados = async () => {
    const targets = selectedUsuariosIds
      .map((id) => usuarios.find((u) => u.id_usuario === id))
      .filter((u) => u && u.id_usuario !== user?.id_usuario && !usuarioEstaActivo(u));
    if (targets.length === 0) {
      setError('No hay usuarios inhabilitados seleccionables para reactivar.');
      return;
    }
    if (
      !window.confirm(
        `¿Reactivar ${targets.length} usuario(s)? Podrán volver a iniciar sesión.`
      )
    ) {
      return;
    }
    setError('');
    try {
      setLoading(true);
      for (const u of targets) {
        const res = await fetch(`/api/usuarios/${u.id_usuario}`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify({ estado: 'activo' })
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.mensaje || 'Error al reactivar');
      }
      setSelectedUsuariosIds([]);
      await cargarUsuarios();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const seleccionIncluyeActivos = useMemo(
    () =>
      selectedUsuariosIds.some((id) => {
        const u = usuarios.find((x) => x.id_usuario === id);
        return u && u.id_usuario !== user?.id_usuario && usuarioEstaActivo(u);
      }),
    [selectedUsuariosIds, usuarios, user?.id_usuario]
  );

  const seleccionIncluyeInhabilitados = useMemo(
    () =>
      selectedUsuariosIds.some((id) => {
        const u = usuarios.find((x) => x.id_usuario === id);
        return u && u.id_usuario !== user?.id_usuario && !usuarioEstaActivo(u);
      }),
    [selectedUsuariosIds, usuarios, user?.id_usuario]
  );

  /** Columna «Acciones» solo visible al marcar al menos un usuario (mismo criterio que en productos). */
  const mostrarColumnaAcciones = selectedUsuariosIds.length >= 1;
  const colSpanTablaUsuarios = mostrarColumnaAcciones ? 9 : 8;

  const hayFiltrosUsuariosLista =
    Boolean(buscarUsuariosInput.trim()) || Boolean(filtroRolLista);

  const limpiarFiltrosUsuariosLista = () => {
    setBuscarUsuariosInput('');
    setBuscarUsuariosDebounced('');
    setFiltroRolLista('');
  };

  const abrirNuevoUsuario = () => {
    setEditingUserId(null);
    resetEstadoAltaNuevoUsuario();
    const opcionesSinAdmin = roles.filter(
      (r) => r.nombre_rol !== 'Cliente' && r.nombre_rol !== 'Administrador'
    );
    setFormUsuario({
      ...formUsuarioVacio,
      id_rol: opcionesSinAdmin[0]?.id_rol ?? ''
    });
    setModalUsuarioOpen(true);
  };

  const abrirEditarUsuario = (u, fromBulkQueue = false) => {
    if (!fromBulkQueue) bulkEditQueueRef.current = [];
    setEditingUserId(u.id_usuario);
    resetEstadoAltaNuevoUsuario();
    setFormUsuario({
      nombre_usuario: u.nombre_usuario || '',
      correo_usuario: u.correo_usuario || '',
      contraseña: '',
      contraseña_confirmacion: '',
      telefono: u.telefono || '',
      direccion: u.direccion || '',
      id_rol: u.id_rol,
      correo_verificado: Boolean(u.correo_verificado)
    });
    setModalUsuarioOpen(true);
  };

  const cuerpoSolicitarAltaVerificacion = () => ({
    nombre_usuario: formUsuario.nombre_usuario.trim(),
    correo_usuario: formUsuario.correo_usuario.trim(),
    contraseña: formUsuario.contraseña,
    contraseña_confirmacion: formUsuario.contraseña_confirmacion,
    telefono: formUsuario.telefono.trim() || null,
    direccion: formUsuario.direccion.trim() || null,
    id_rol: Number(formUsuario.id_rol)
  });

  const solicitarCodigoAltaUsuario = async () => {
    setError('');
    if (formUsuario.contraseña !== formUsuario.contraseña_confirmacion) {
      setError('La contraseña y la confirmación no coinciden');
      return;
    }
    const pol = validarPoliticaContraseña(formUsuario.contraseña);
    if (!pol.valida) {
      setError(pol.mensaje);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/usuarios/solicitar-alta-verificacion', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(cuerpoSolicitarAltaVerificacion())
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.mensaje || 'No se pudo enviar el código de verificación');
      setCanalEnvioAlta(d.envio_por === 'smtp' ? 'smtp' : 'consola');
      setMsgAltaUsuario(d.mensaje || '');
      setCodigoVerificacionAlta('');
      setPasoAltaNuevoUsuario(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const reenviarCodigoAltaUsuario = async () => {
    setError('');
    setMsgAltaUsuario('');
    if (formUsuario.contraseña !== formUsuario.contraseña_confirmacion) {
      setError('La contraseña y la confirmación no coinciden');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/usuarios/solicitar-alta-verificacion', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(cuerpoSolicitarAltaVerificacion())
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.mensaje || 'No se pudo reenviar el código');
      setCanalEnvioAlta(d.envio_por === 'smtp' ? 'smtp' : 'consola');
      setMsgAltaUsuario(d.mensaje || '');
      setCodigoVerificacionAlta('');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const confirmarAltaUsuario = async () => {
    setError('');
    const soloDigitos = String(codigoVerificacionAlta).replace(/\D/g, '').slice(0, 6);
    if (soloDigitos.length !== 6) {
      setError('Ingrese el código de 6 dígitos.');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/usuarios/confirmar-alta-verificacion', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          correo_usuario: formUsuario.correo_usuario.trim(),
          codigo: soloDigitos
        })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          d.mensaje || d.error || d.detalle || 'No se pudo crear el usuario'
        );
      }
      cerrarModalUsuario();
      await cargarUsuarios();
      await cargarSolicitudesRecuperacion();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitModalUsuario = async (e) => {
    e.preventDefault();
    setError('');
    if (editingUserId) {
      try {
        setLoading(true);
        const body = {
          nombre_usuario: formUsuario.nombre_usuario.trim(),
          telefono: formUsuario.telefono.trim() || null,
          direccion: formUsuario.direccion.trim() || null,
          id_rol: Number(formUsuario.id_rol),
          correo_verificado: Boolean(formUsuario.correo_verificado)
        };
        const res = await fetch(`/api/usuarios/${editingUserId}`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify(body)
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.mensaje || 'No se pudo actualizar');

        const q = bulkEditQueueRef.current;
        if (q.length > 1) {
          bulkEditQueueRef.current = q.slice(1);
          const list = await cargarUsuarios({ keepSelection: true });
          const nextId = bulkEditQueueRef.current[0];
          const next = list.find((x) => x.id_usuario === nextId);
          if (next) {
            abrirEditarUsuario(next, true);
            await cargarSolicitudesRecuperacion();
            setLoading(false);
            return;
          }
        }
        bulkEditQueueRef.current = [];
        cerrarModalUsuario();
        await cargarUsuarios();
        await cargarSolicitudesRecuperacion();
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
      return;
    }
    if (pasoAltaNuevoUsuario === 1) {
      await solicitarCodigoAltaUsuario();
      return;
    }
    await confirmarAltaUsuario();
  };

  const atenderSolicitud = async (id_solicitud) => {
    setError('');
    try {
      setLoading(true);
      const res = await fetch(
        `/api/usuarios/solicitudes-recuperacion/${id_solicitud}/atender`,
        { method: 'POST', headers: authHeaders() }
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.mensaje || 'No se pudo atender la solicitud');
      setModalClaveTemporal({
        open: true,
        clave: d.contraseña_temporal || '',
        detalle: d.usuario?.nombre_usuario
          ? `Usuario: ${d.usuario.nombre_usuario} (${d.usuario.correo_usuario})`
          : ''
      });
      await cargarUsuarios();
      await cargarSolicitudesRecuperacion();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const cambiarEstadoCuenta = async (u, nuevoEstado) => {
    const esInactivar = nuevoEstado === 'inactivo';
    const msg = esInactivar
      ? `¿Inhabilitar a ${u.nombre_usuario}? No podrá iniciar sesión hasta que reactive la cuenta.`
      : `¿Reactivar la cuenta de ${u.nombre_usuario}? Podrá volver a iniciar sesión.`;
    if (!window.confirm(msg)) return;
    setError('');
    try {
      setCambiandoEstadoId(u.id_usuario);
      const res = await fetch(`/api/usuarios/${u.id_usuario}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ estado: nuevoEstado })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.mensaje || 'No se pudo actualizar el estado');
      await cargarUsuarios();
    } catch (err) {
      setError(err.message);
    } finally {
      setCambiandoEstadoId(null);
    }
  };

  const restablecerClaveUsuario = async (u) => {
    if (
      !window.confirm(
        `¿Generar una nueva contraseña para ${u.nombre_usuario}? Se mostrará aquí para que la comunique al usuario.`
      )
    ) {
      return;
    }
    setError('');
    try {
      setLoading(true);
      const res = await fetch(`/api/usuarios/${u.id_usuario}/restablecer-clave-admin`, {
        method: 'POST',
        headers: authHeaders()
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.mensaje || 'No se pudo restablecer la contraseña');
      setModalClaveTemporal({
        open: true,
        clave: d.contraseña_temporal || '',
        detalle: d.usuario?.correo_usuario
          ? `${d.usuario.nombre_usuario} · ${d.usuario.correo_usuario}`
          : ''
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const abrirCrearRol = () => {
    setRolEditandoId(null);
    setErrorRol('');
    setFormRol({
      nombre_rol: '',
      modulosSeleccionados: [...MODULOS_ASIGNABLES]
    });
    setModalRolOpen(true);
    setPanelRolesOpen(false);
    void cargarRoles();
  };

  const abrirEditarRol = (r) => {
    setRolEditandoId(r.id_rol);
    setErrorRol('');
    const opciones = modulosOpcionesParaNombreRol(r.nombre_rol);
    const actuales = Array.isArray(r.modulos_menu)
      ? r.modulos_menu.filter((m) => opciones.includes(m))
      : [];
    setFormRol({
      nombre_rol: r.nombre_rol,
      modulosSeleccionados:
        r.nombre_rol === 'Administrador'
          ? [...MODULOS_ASIGNABLES]
          : actuales
    });
    setModalRolOpen(true);
    setPanelRolesOpen(false);
  };

  const nombreRolFormEfectivo = useMemo(() => {
    if (rolEditandoId != null) {
      return roles.find((x) => x.id_rol === rolEditandoId)?.nombre_rol ?? '';
    }
    return formRol.nombre_rol.trim();
  }, [rolEditandoId, roles, formRol.nombre_rol]);

  const opcionesModulosRolForm = useMemo(
    () => modulosOpcionesParaNombreRol(nombreRolFormEfectivo || 'Nuevo'),
    [nombreRolFormEfectivo]
  );

  const toggleModuloRol = (nombre) => {
    setFormRol((prev) => {
      const opts = modulosOpcionesParaNombreRol(
        rolEditandoId != null
          ? roles.find((x) => x.id_rol === rolEditandoId)?.nombre_rol ?? ''
          : prev.nombre_rol.trim() || 'Nuevo'
      );
      const set = new Set(prev.modulosSeleccionados.filter((m) => opts.includes(m)));
      if (set.has(nombre)) set.delete(nombre);
      else set.add(nombre);
      return { ...prev, modulosSeleccionados: [...set] };
    });
  };

  const marcarTodosModulosRol = (todos) => {
    setFormRol((prev) => {
      const opts = modulosOpcionesParaNombreRol(
        rolEditandoId != null
          ? roles.find((x) => x.id_rol === rolEditandoId)?.nombre_rol ?? ''
          : prev.nombre_rol.trim() || 'Nuevo'
      );
      return {
        ...prev,
        modulosSeleccionados: todos ? [...opts] : []
      };
    });
  };

  const submitRol = async (e) => {
    e.preventDefault();
    setErrorRol('');
    try {
      setLoading(true);
      const nombre = formRol.nombre_rol.trim();
      if (!nombre) {
        throw new Error('Indique el nombre del rol');
      }
      if (rolEditandoId) {
        const r = roles.find((x) => x.id_rol === rolEditandoId);
        const body = {
          nombre_rol: nombre,
          modulos_menu:
            r?.nombre_rol === 'Administrador' || nombre === 'Administrador'
              ? null
              : [...formRol.modulosSeleccionados]
        };
        const res = await fetch(`/api/roles/${rolEditandoId}`, {
          method: 'PUT',
          headers: authHeaders(),
          body: JSON.stringify(body)
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.mensaje || 'No se pudo actualizar el rol');
        setModalRolOpen(false);
        await cargarRoles();
        await cargarUsuarios();
      } else {
        const body = {
          nombre_rol: nombre,
          modulos_menu: nombre === 'Administrador' ? null : [...formRol.modulosSeleccionados]
        };
        const res = await fetch('/api/roles', {
          method: 'POST',
          headers: authHeaders(),
          body: JSON.stringify(body)
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.mensaje || 'No se pudo crear el rol');
        await cargarRoles();
        await cargarUsuarios();
        setFormRol({
          nombre_rol: '',
          modulosSeleccionados: [...MODULOS_ASIGNABLES]
        });
      }
    } catch (err) {
      setErrorRol(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (user?.rol?.nombre_rol !== 'Administrador') {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-sm text-amber-900">
        Solo el administrador puede gestionar usuarios y roles.
      </div>
    );
  }

  const esRolAdminEnFormulario =
    nombreRolFormEfectivo === 'Administrador' ||
    (rolEditandoId != null &&
      roles.find((x) => x.id_rol === rolEditandoId)?.nombre_rol === 'Administrador');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">Usuarios y Roles</h1>         
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPanelRolesOpen(true)}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
          >
            Gestionar roles
          </button>
          <button
            type="button"
            onClick={abrirCrearRol}
            className="inline-flex items-center justify-center rounded-lg border border-brand-dark/30 bg-white px-4 py-2.5 text-sm font-medium text-brand-dark hover:bg-slate-50 transition-colors"
          >
            Crear rol
          </button>
          <button
            type="button"
            onClick={abrirNuevoUsuario}
            className="inline-flex items-center justify-center rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            Nuevo usuario
          </button>
        </div>
      </div>

      {error && !modalUsuarioOpen && !modalRolOpen && !panelRolesOpen && !modalClaveTemporal.open && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrar usuarios por estado">
        <span className="text-xs font-medium text-slate-500 w-full sm:w-auto">Mostrar:</span>
        {[
          { id: 'activos', label: 'Activos', count: conteosPestanasUsuarios.activos },
          {
            id: 'inactivos',
            label: 'Inhabilitados',
            count: conteosPestanasUsuarios.inhabilitados
          }
        ].map((opt) => {
          const sel = filtroEstadoLista === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={sel}
              onClick={() => setFiltroEstadoLista(opt.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-slate-400 ${
                sel
                  ? 'bg-slate-800 text-white shadow-sm ring-2 ring-slate-700/40'
                  : 'bg-white border border-slate-200 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <span>{opt.label}</span>
              <span
                className={`tabular-nums min-w-[1.5rem] text-center rounded-md px-1.5 py-0.5 text-xs font-bold ${
                  sel ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-800'
                }`}
              >
                {opt.count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-slate-100/80">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="min-w-0 flex-1 sm:max-w-md">
            <label htmlFor="usuarios-buscar" className="block text-xs font-medium text-slate-600">
              Buscar
            </label>
            <input
              id="usuarios-buscar"
              type="search"
              value={buscarUsuariosInput}
              onChange={(e) => setBuscarUsuariosInput(e.target.value)}
              placeholder="Nombre, correo, teléfono o rol…"
              autoComplete="off"
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-yellow/50"
            />
          </div>
          <div className="sm:min-w-[11rem]">
            <label htmlFor="usuarios-filtro-rol" className="block text-xs font-medium text-slate-600">
              Rol
            </label>
            <select
              id="usuarios-filtro-rol"
              value={filtroRolLista}
              onChange={(e) => setFiltroRolLista(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-yellow/50"
            >
              <option value="">Todos los roles</option>
              {rolesParaUsuario.map((r) => (
                <option key={r.id_rol} value={String(r.id_rol)}>
                  {r.nombre_rol}
                </option>
              ))}
            </select>
          </div>
          {hayFiltrosUsuariosLista && (
            <button
              type="button"
              onClick={limpiarFiltrosUsuariosLista}
              className="text-sm font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {solicitudesPendientes.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-4 shadow-sm">
          <h2 className="text-sm font-semibold text-amber-950">
            Solicitudes de recuperación de contraseña ({solicitudesPendientes.length})
          </h2>
          <p className="mt-1 text-xs text-amber-900/90">
            Solo usuarios con correo verificado pueden crear estas solicitudes desde el inicio de sesión.
            Al atender, se genera una clave temporal: comuníquela al usuario por un canal seguro.
          </p>
          <ul className="mt-3 divide-y divide-amber-200/80 text-sm">
            {solicitudesPendientes.map((s) => (
              <li
                key={s.id_solicitud}
                className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0"
              >
                <div>
                  <span className="font-medium text-slate-900">{s.nombre_usuario}</span>
                  <span className="text-slate-600"> · {s.correo_usuario}</span>
                  <span className="block text-xs text-slate-500">
                    Solicitud:{' '}
                    {s.fecha_solicitud
                      ? new Date(s.fecha_solicitud).toLocaleString()
                      : '—'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => atenderSolicitud(s.id_solicitud)}
                  disabled={loading}
                  className="shrink-0 rounded-lg bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Atender y nueva clave
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {selectedUsuariosIds.length > 1 && (
        <div
          className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-yellow/40 bg-brand-yellow/10 px-3 py-2.5 text-sm"
          role="region"
          aria-label="Acciones para usuarios seleccionados"
        >
          <span className="font-semibold text-brand-dark tabular-nums">
            {selectedUsuariosIds.length} seleccionado
            {selectedUsuariosIds.length === 1 ? '' : 's'}
          </span>
          <span className="hidden sm:inline text-slate-500">·</span>
          <button
            type="button"
            onClick={toolbarEditar}
            className="rounded-lg bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
          >
            {selectedUsuariosIds.length >= 2 ? 'Editar uno a uno' : 'Editar'}
          </button>
          <button
            type="button"
            onClick={toolbarNuevaClave}
            disabled={selectedUsuariosIds.length !== 1}
            title={
              selectedUsuariosIds.length !== 1
                ? 'Seleccione un solo usuario para generar y ver la contraseña temporal'
                : undefined
            }
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Nueva clave
          </button>
          {seleccionIncluyeActivos && (
            <button
              type="button"
              onClick={() => void toolbarInhabilitarSeleccionados()}
              disabled={loading}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              Inhabilitar
            </button>
          )}
          {seleccionIncluyeInhabilitados && (
            <button
              type="button"
              onClick={() => void toolbarReactivarSeleccionados()}
              disabled={loading}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
            >
              Reactivar
            </button>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ring-1 ring-sky-100/40">
        <div className="overflow-x-auto">
          <table className="mym-table min-w-full text-left">
            <thead className="mym-thead">
              <tr>
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    checked={
                      idsSeleccionablesEnVista.length > 0 &&
                      idsSeleccionablesEnVista.every((id) =>
                        selectedUsuariosIds.includes(id)
                      )
                    }
                    onChange={handleSelectAllUsuarios}
                    className="mym-checkbox"
                    aria-label="Seleccionar usuarios de esta página"
                  />
                </th>
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Correo</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Correo verif.</th>
                <th className="px-4 py-3 font-medium">Rol</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Registrado por</th>
                <th className="px-4 py-3 font-medium">Módulos (vía rol)</th>
                <th className="px-4 py-3 font-medium whitespace-nowrap">Estado cuenta</th>
                {mostrarColumnaAcciones && (
                  <th className="px-4 py-3 font-medium min-w-[11rem]">Acciones</th>
                )}
              </tr>
            </thead>
            <tbody>
              {loading && usuarios.length === 0 ? (
                <tr>
                  <td colSpan={colSpanTablaUsuarios} className="px-4 py-8 text-center text-slate-500">
                    Cargando…
                  </td>
                </tr>
              ) : usuarios.length === 0 ? (
                <tr>
                  <td colSpan={colSpanTablaUsuarios} className="px-4 py-8 text-center text-slate-500">
                    No hay usuarios.
                  </td>
                </tr>
              ) : usuariosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={colSpanTablaUsuarios} className="px-4 py-8 text-center text-slate-500">
                    {filtroEstadoLista === 'activos'
                      ? 'No hay usuarios activos.'
                      : 'No hay usuarios inhabilitados.'}
                  </td>
                </tr>
              ) : (
                usuariosPagina.map((u) => (
                  <tr key={u.id_usuario}>
                    <td className="px-4 py-3 align-top">
                      <input
                        type="checkbox"
                        checked={selectedUsuariosIds.includes(u.id_usuario)}
                        onChange={() => toggleSelectUsuario(u.id_usuario)}
                        disabled={user?.id_usuario === u.id_usuario}
                        className="mym-checkbox"
                        title={
                          user?.id_usuario === u.id_usuario
                            ? 'No puede seleccionar su propia cuenta'
                            : undefined
                        }
                        aria-label={`Seleccionar ${u.nombre_usuario || 'usuario'}`}
                      />
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{u.nombre_usuario}</td>
                    <td className="px-4 py-3 text-slate-600">{u.correo_usuario}</td>
                    <td className="px-4 py-3">
                      {u.correo_verificado ? (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800">
                          Sí
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                          No
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.rol?.nombre_rol ?? '—'}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-[10rem]">
                      <span className="line-clamp-2 text-sm" title={u.usuario_creador?.nombre_usuario || ''}>
                        {u.usuario_creador?.nombre_usuario ?? '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-md">
                      <span className="line-clamp-2">{descripcionModulosUsuario(u)}</span>
                    </td>
                    <td className="px-4 py-3 align-top">
                      {usuarioEstaActivo(u) ? (
                        <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-900">
                          Activo
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-800">
                          Inhabilitado
                        </span>
                      )}
                    </td>
                    {mostrarColumnaAcciones && (
                      <td className="px-4 py-3 align-top">
                        {selectedUsuariosIds.includes(u.id_usuario) ? (
                          <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
                            <button
                              type="button"
                              onClick={() => abrirEditarUsuario(u)}
                              className="text-left text-sm font-medium text-brand-dark hover:underline"
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              onClick={() => restablecerClaveUsuario(u)}
                              className="text-left text-sm font-medium text-slate-700 hover:underline"
                            >
                              Nueva clave
                            </button>
                            {user?.id_usuario !== u.id_usuario && usuarioEstaActivo(u) && (
                              <button
                                type="button"
                                onClick={() => cambiarEstadoCuenta(u, 'inactivo')}
                                disabled={cambiandoEstadoId === u.id_usuario}
                                className="text-left text-sm font-medium text-rose-700 hover:underline disabled:opacity-50"
                              >
                                {cambiandoEstadoId === u.id_usuario ? '…' : 'Inhabilitar'}
                              </button>
                            )}
                            {user?.id_usuario !== u.id_usuario && !usuarioEstaActivo(u) && (
                              <button
                                type="button"
                                onClick={() => cambiarEstadoCuenta(u, 'activo')}
                                disabled={cambiandoEstadoId === u.id_usuario}
                                className="text-left text-sm font-medium text-emerald-800 hover:underline disabled:opacity-50"
                              >
                                {cambiandoEstadoId === u.id_usuario ? '…' : 'Reactivar'}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {usuariosFiltrados.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Total en esta vista:{' '}
              <strong className="tabular-nums">{usuariosFiltrados.length}</strong>
              {totalPagesUsuarios > 1 && (
                <>
                  {' '}
                  · Página <strong className="tabular-nums">{usuariosPage}</strong> de{' '}
                  <strong className="tabular-nums">{totalPagesUsuarios}</strong>
                </>
              )}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={usuariosPage <= 1 || loading}
                onClick={() => setUsuariosPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-2 py-1 font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
              >
                Anterior
              </button>
              <span className="tabular-nums hidden sm:inline">
                Página {usuariosPage} de {totalPagesUsuarios}
              </span>
              <button
                type="button"
                disabled={usuariosPage >= totalPagesUsuarios || loading}
                onClick={() => setUsuariosPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 px-2 py-1 font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Panel listado roles */}
      {panelRolesOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-brand-dark/40 backdrop-blur-sm"
            aria-label="Cerrar"
            onClick={() => setPanelRolesOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="panel-roles-titulo"
            className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mym-dialog-header flex items-start justify-between gap-3">
              <MymModalHeaderTitle
                title="Roles y módulos del menú"
                titleId="panel-roles-titulo"
              />
              <button
                type="button"
                onClick={() => setPanelRolesOpen(false)}
                className="btn-modal-dismiss text-sm"
              >
                Cerrar
              </button>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              Edite un rol para cambiar qué secciones del menú ven los usuarios con ese rol.
            </p>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={abrirCrearRol}
                className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark"
              >
                + Nuevo rol
              </button>
            </div>
            <table className="mym-table mt-4 min-w-full text-left">
              <thead className="mym-thead">
                <tr>
                  <th className="py-2 pr-2 font-medium">Rol</th>
                  <th className="py-2 font-medium">Módulos menú</th>
                  <th className="py-2 w-24" />
                </tr>
              </thead>
              <tbody>
                {roles.map((r) => (
                  <tr key={r.id_rol}>
                    <td className="py-2 pr-2 font-medium text-slate-900">{r.nombre_rol}</td>
                    <td className="py-2 text-slate-600 max-w-md">
                      <span className="line-clamp-2">{descripcionModulosRol(r)}</span>
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => abrirEditarRol(r)}
                        className="text-sm font-medium text-brand-dark hover:underline"
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal usuario */}
      {modalUsuarioOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-brand-dark/40 backdrop-blur-sm"
            aria-label="Cerrar"
            onClick={cerrarModalUsuario}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-usuario-titulo"
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mym-dialog-header flex items-start justify-between gap-3">
              <MymModalHeaderTitle
                title={editingUserId ? 'Editar usuario' : 'Nuevo usuario'}
                titleId="modal-usuario-titulo"
              />
              <button
                type="button"
                onClick={cerrarModalUsuario}
                className="btn-modal-dismiss text-sm"
              >
                Cerrar
              </button>
            </div>
            {error && modalUsuarioOpen && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {error}
              </div>
            )}
            <form onSubmit={handleSubmitModalUsuario} className="mt-4 space-y-4">
              {!editingUserId && pasoAltaNuevoUsuario === 2 ? (
                <>
                  <p className="text-sm text-slate-600">
                    {canalEnvioAlta === 'smtp' ? (
                      <>
                        Se envió un código a{' '}
                        <span className="font-medium">{formUsuario.correo_usuario.trim()}</span>.
                        Revise también spam.
                      </>
                    ) : (
                      <>
                        Correo:{' '}
                        <span className="font-medium">{formUsuario.correo_usuario.trim()}</span>.
                      </>
                    )}{' '}
                    Introduzca el código de 6 dígitos para crear la cuenta.
                  </p>
                  {msgAltaUsuario && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                      {msgAltaUsuario}
                    </div>
                  )}
                  <CampoTextoConValidacion
                    id="codigo-alta-usuario"
                    label="Código de verificación (6 dígitos)"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={codigoVerificacionAlta}
                    onChange={(e) =>
                      setCodigoVerificacionAlta(
                        e.target.value.replace(/[^\d]/g, '').slice(0, 6)
                      )
                    }
                    validate={estadoCodigo6Digitos}
                    placeholder="000000"
                    required
                    labelClassName="block text-xs font-medium text-slate-600 mb-1"
                    wrapperClassName=""
                    inputPaddingY="py-2"
                    classNameExtra="font-mono tracking-widest"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setPasoAltaNuevoUsuario(1);
                        setCodigoVerificacionAlta('');
                        setMsgAltaUsuario('');
                        setError('');
                      }}
                      className="font-medium text-slate-600 hover:underline"
                    >
                      ← Volver al formulario
                    </button>
                    <button
                      type="button"
                      onClick={reenviarCodigoAltaUsuario}
                      disabled={loading}
                      className="font-medium text-brand-dark hover:underline disabled:opacity-50"
                    >
                      Reenviar código
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <CampoTextoConValidacion
                    id="modal-usuario-nombre"
                    label="Nombre"
                    name="nombre_usuario"
                    value={formUsuario.nombre_usuario}
                    onChange={(e) =>
                      setFormUsuario((p) => ({ ...p, nombre_usuario: e.target.value }))
                    }
                    validate={estadoNombreUsuario}
                    required
                    labelClassName="block text-xs font-medium text-slate-600 mb-1"
                    inputPaddingY="py-2"
                  />
                  {!editingUserId && (
                    <>
                      <CampoTextoConValidacion
                        id="modal-usuario-correo"
                        label="Correo"
                        type="email"
                        value={formUsuario.correo_usuario}
                        onChange={(e) =>
                          setFormUsuario((p) => ({ ...p, correo_usuario: e.target.value }))
                        }
                        validate={estadoCorreo}
                        required
                        labelClassName="block text-xs font-medium text-slate-600 mb-1"
                        inputPaddingY="py-2"
                      />
                      <CampoContraseñaConVisibilidad
                        id="alta-usuario-contraseña"
                        label="Contraseña"
                        value={formUsuario.contraseña}
                        onChange={(e) =>
                          setFormUsuario((p) => ({ ...p, contraseña: e.target.value }))
                        }
                        required
                        minLength={8}
                        autoComplete="new-password"
                        inputClassName="w-full rounded-lg pl-3 pr-12 py-2 text-sm focus:outline-none focus:ring-2"
                        validacion={estadoContraseñaPolitica(formUsuario.contraseña)}
                        hint={
                          <p className="mt-1 text-[11px] text-slate-500">{TEXTO_REQUISITOS_CONTRASEÑA}</p>
                        }
                      />
                      <CampoContraseñaConVisibilidad
                        id="alta-usuario-contraseña-confirm"
                        label="Confirmar contraseña"
                        value={formUsuario.contraseña_confirmacion}
                        onChange={(e) =>
                          setFormUsuario((p) => ({
                            ...p,
                            contraseña_confirmacion: e.target.value
                          }))
                        }
                        required
                        minLength={8}
                        autoComplete="new-password"
                        inputClassName="w-full rounded-lg pl-3 pr-12 py-2 text-sm focus:outline-none focus:ring-2"
                        validacion={estadoConfirmarContraseña(
                          formUsuario.contraseña_confirmacion,
                          formUsuario.contraseña
                        )}
                      />
                    </>
                  )}
                  {editingUserId && (
                    <label className="flex items-start gap-2 cursor-pointer rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(formUsuario.correo_verificado)}
                        onChange={(e) =>
                          setFormUsuario((p) => ({ ...p, correo_verificado: e.target.checked }))
                        }
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <span>
                        Correo verificado (solo administrador; habilita recuperación de contraseña por
                        solicitud)
                      </span>
                    </label>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Rol</label>
                    <select
                      name="id_rol"
                      value={formUsuario.id_rol}
                      onChange={(e) => setFormUsuario((p) => ({ ...p, id_rol: e.target.value }))}
                      required
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    >
                      {rolesParaSelectModal.map((r) => (
                        <option key={r.id_rol} value={r.id_rol}>
                          {r.nombre_rol}
                        </option>
                      ))}
                    </select>
                  </div>
                  {rolSeleccionado && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      <span className="font-semibold text-slate-800">Módulos de este rol: </span>
                      {descripcionModulosRol(rolSeleccionado)}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        cerrarModalUsuario();
                        setPanelRolesOpen(true);
                      }}
                      className="text-xs font-medium text-brand-dark hover:underline"
                    >
                      Gestionar roles
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        cerrarModalUsuario();
                        abrirCrearRol();
                      }}
                      className="text-xs font-medium text-brand-dark hover:underline"
                    >
                      Crear rol
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <CampoTextoConValidacion
                      id="modal-usuario-telefono"
                      label="Teléfono"
                      value={formUsuario.telefono}
                      onChange={(e) =>
                        setFormUsuario((p) => ({
                          ...p,
                          telefono: soloDigitos(e.target.value, 10)
                        }))
                      }
                      validate={estadoTelefonoUsuario}
                      inputMode="numeric"
                      autoComplete="tel-national"
                      labelClassName="block text-xs font-medium text-slate-600 mb-1"
                      inputPaddingY="py-2"
                    />
                    <div>
                      <label className="block text-xs font-medium text-slate-600">Dirección</label>
                      <input
                        value={formUsuario.direccion}
                        onChange={(e) => setFormUsuario((p) => ({ ...p, direccion: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                      />
                    </div>
                  </div>
                </>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={cerrarModalUsuario}
                  className="btn-modal-dismiss-bordered"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark hover:opacity-95 disabled:opacity-50"
                >
                  {loading
                    ? 'Procesando…'
                    : editingUserId
                      ? 'Guardar'
                      : pasoAltaNuevoUsuario === 2
                        ? 'Crear usuario'
                        : 'Enviar código al correo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal crear / editar rol */}
      {modalRolOpen && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-brand-dark/40 backdrop-blur-sm"
            aria-label="Cerrar"
            onClick={() => setModalRolOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-rol-titulo"
            className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="mym-dialog-header flex items-start justify-between gap-3">
              <MymModalHeaderTitle
                title={rolEditandoId ? 'Editar rol' : 'Nuevo rol'}
                titleId="modal-rol-titulo"
              />
              <button
                type="button"
                onClick={() => setModalRolOpen(false)}
                className="btn-modal-dismiss text-sm"
              >
                Cerrar
              </button>
            </div>
            {!rolEditandoId && (
              <p className="mt-1 text-sm text-slate-500">
                Revise los roles ya registrados y complete el formulario inferior para añadir otro. Tras
                crear, la tabla se actualiza y puede seguir agregando roles sin cerrar esta ventana.
              </p>
            )}
            {errorRol && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {errorRol}
              </div>
            )}
            {!rolEditandoId && (
              <div className="mt-4 rounded-xl border border-slate-200 overflow-hidden">
                <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
                  Roles registrados
                </div>
                <div className="max-h-52 overflow-y-auto">
                  <table className="mym-table min-w-full text-left">
                    <thead className="mym-thead sticky top-0 z-10 shadow-sm">
                      <tr>
                        <th className="px-3 py-2 font-medium">Rol</th>
                        <th className="px-3 py-2 font-medium">Módulos del menú</th>
                        <th className="px-3 py-2 w-24" />
                      </tr>
                    </thead>
                    <tbody>
                      {roles.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="px-3 py-6 text-center text-slate-500">
                            No hay roles registrados.
                          </td>
                        </tr>
                      ) : (
                        roles.map((r) => (
                          <tr key={r.id_rol}>
                            <td className="px-3 py-2 font-medium text-slate-900">{r.nombre_rol}</td>
                            <td className="px-3 py-2 text-slate-600 max-w-xs">
                              <span className="line-clamp-2 text-xs">{descripcionModulosRol(r)}</span>
                            </td>
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                onClick={() => abrirEditarRol(r)}
                                className="text-xs font-medium text-brand-dark hover:underline"
                              >
                                Editar
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <p className={`text-xs font-semibold text-slate-700 ${rolEditandoId ? 'mt-4' : 'mt-5'}`}>
              {rolEditandoId ? 'Datos del rol' : 'Datos del nuevo rol'}
            </p>
            <form onSubmit={submitRol} className="mt-2 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600">Nombre del rol</label>
                <input
                  value={formRol.nombre_rol}
                  onChange={(e) => {
                    const v = e.target.value;
                    setFormRol((p) => {
                      const next = { ...p, nombre_rol: v };
                      if (!rolEditandoId && v.trim() === 'Cliente') {
                        next.modulosSeleccionados = [...MODULOS_VISTA_CLIENTE];
                      }
                      if (!rolEditandoId && v.trim() !== 'Cliente' && p.nombre_rol.trim() === 'Cliente') {
                        next.modulosSeleccionados = [...MODULOS_ASIGNABLES];
                      }
                      return next;
                    });
                  }}
                  required
                  disabled={rolEditandoId != null && roles.find((x) => x.id_rol === rolEditandoId)?.nombre_rol === 'Administrador'}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-100 disabled:text-slate-500"
                />
                {rolEditandoId != null &&
                  roles.find((x) => x.id_rol === rolEditandoId)?.nombre_rol === 'Administrador' && (
                    <p className="mt-1 text-xs text-slate-500">El nombre del rol Administrador no se modifica.</p>
                  )}
              </div>

              {esRolAdminEnFormulario ? (
                <p className="text-xs text-slate-600">
                  El administrador tiene acceso a todos los módulos del menú; no se guarda lista
                  restrictiva.
                </p>
              ) : (
                <fieldset className="rounded-lg border border-slate-200 p-3">
                  <legend className="px-1 text-xs font-semibold text-slate-700">
                    Módulos del menú lateral
                  </legend>
                  <p className="mb-2 text-xs text-slate-500">
                    {nombreRolFormEfectivo === 'Cliente'
                      ? 'Solo se permiten vistas de catálogo para clientes.'
                      : '«Usuarios» solo aplica a cuentas administrador en el sistema.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => marcarTodosModulosRol(true)}
                      className="text-xs font-medium text-brand-dark hover:underline"
                    >
                      Marcar todos
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => marcarTodosModulosRol(false)}
                      className="text-xs font-medium text-brand-dark hover:underline"
                    >
                      Desmarcar todos
                    </button>
                  </div>
                  <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {opcionesModulosRolForm.map((m) => (
                      <li key={m}>
                        <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={formRol.modulosSeleccionados.includes(m)}
                            onChange={() => toggleModuloRol(m)}
                            className="rounded border-slate-300"
                          />
                          {m}
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalRolOpen(false)}
                  className="btn-modal-dismiss-bordered"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark disabled:opacity-50"
                >
                  {loading ? 'Guardando…' : rolEditandoId ? 'Guardar rol' : 'Crear rol'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modalClaveTemporal.open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-brand-dark/40 backdrop-blur-sm"
            aria-label="Cerrar"
            onClick={() => setModalClaveTemporal({ open: false, clave: '', detalle: '' })}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="clave-temp-titulo"
            className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200"
          >
            <div className="mym-dialog-header flex items-start justify-between gap-3">
              <MymModalHeaderTitle
                title="Contraseña temporal"
                subtitle={modalClaveTemporal.detalle}
                titleId="clave-temp-titulo"
              />
              <button
                type="button"
                onClick={() => setModalClaveTemporal({ open: false, clave: '', detalle: '' })}
                className="btn-modal-dismiss text-sm"
              >
                Cerrar
              </button>
            </div>
            {!modalClaveTemporal.detalle && (
              <p className="mt-2 text-sm text-slate-600">{modalClaveTemporal.detalle}</p>
            )}
            <p className="mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              Copie y envíe esta clave al usuario por un medio seguro. No volverá a mostrarse desde el
              servidor.
            </p>
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3 font-mono text-sm break-all text-slate-900">
              {modalClaveTemporal.clave || '—'}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setModalClaveTemporal({ open: false, clave: '', detalle: '' })}
                className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark transition-colors hover:bg-yellow-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow/60"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}