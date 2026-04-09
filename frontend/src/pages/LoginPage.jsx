import React, { useCallback, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { esCorreoConDominioValido } from '../utils/validacionesColombia.js';
import {
  TEXTO_REQUISITOS_CONTRASEÑA,
  validarPoliticaContraseña
} from '../utils/politicaContraseña.js';
import { CampoContraseñaConVisibilidad } from '../components/CampoContraseñaConVisibilidad.jsx';
import { CampoTextoConValidacion } from '../components/CampoTextoConValidacion.jsx';
import {
  estadoCodigo6Digitos,
  estadoContraseñaPolitica,
  estadoCorreo,
  estadoConfirmarContraseña
} from '../utils/validacionVisualCampos.js';

export function LoginPage() {
  const { login } = useAuth();
  const [correo, setCorreo] = useState('');
  const [contraseña, setContraseña] = useState('');
  const [error, setError] = useState('');
  const [mensajeTrasRecuperacion, setMensajeTrasRecuperacion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalRecuperacion, setModalRecuperacion] = useState(false);
  const [pasoRecuperacion, setPasoRecuperacion] = useState(1);
  const [correoRecuperacion, setCorreoRecuperacion] = useState('');
  const [codigoRecuperacion, setCodigoRecuperacion] = useState('');
  const [nuevaContrasenaRec, setNuevaContrasenaRec] = useState('');
  const [confirmarContrasenaRec, setConfirmarContrasenaRec] = useState('');
  const [msgRecuperacion, setMsgRecuperacion] = useState('');
  const [errorRecuperacion, setErrorRecuperacion] = useState('');
  const [enviandoCodigo, setEnviandoCodigo] = useState(false);
  const [validandoCodigo, setValidandoCodigo] = useState(false);
  const [restableciendo, setRestableciendo] = useState(false);
  /** 'smtp' = se intentó enviar correo real; 'consola' = código solo en terminal del backend */
  const [canalEnvioCodigo, setCanalEnvioCodigo] = useState(null);

  const cerrarModalRecuperacion = useCallback(() => {
    setModalRecuperacion(false);
    setPasoRecuperacion(1);
    setCodigoRecuperacion('');
    setNuevaContrasenaRec('');
    setConfirmarContrasenaRec('');
    setMsgRecuperacion('');
    setErrorRecuperacion('');
    setCanalEnvioCodigo(null);
  }, []);

  const abrirModalRecuperacion = useCallback(() => {
    setModalRecuperacion(true);
    setPasoRecuperacion(1);
    setCorreoRecuperacion(correo.trim());
    setCodigoRecuperacion('');
    setNuevaContrasenaRec('');
    setConfirmarContrasenaRec('');
    setMsgRecuperacion('');
    setErrorRecuperacion('');
    setCanalEnvioCodigo(null);
  }, [correo]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMensajeTrasRecuperacion('');
    if (!esCorreoConDominioValido(correo.trim())) {
      setError(
        'Ingrese un correo válido con @ y dominio (ej. usuario@empresa.com)'
      );
      return;
    }
    setSubmitting(true);
    try {
      await login(correo.trim(), contraseña);
    } catch (err) {
      setError(err.message || 'Error al iniciar sesión');
    } finally {
      setSubmitting(false);
    }
  };

  const enviarCodigoAlCorreo = async (e) => {
    e.preventDefault();
    setErrorRecuperacion('');
    setMsgRecuperacion('');
    const c = correoRecuperacion.trim();
    if (!esCorreoConDominioValido(c)) {
      setErrorRecuperacion(
        'Ingrese un correo válido con @ y dominio (ej. usuario@empresa.com)'
      );
      return;
    }
    setEnviandoCodigo(true);
    try {
      const res = await fetch('/api/auth/enviar-codigo-recuperacion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo_usuario: c })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorRecuperacion(d.mensaje || 'No se pudo enviar el código');
        return;
      }
      setCanalEnvioCodigo(d.envio_por === 'smtp' ? 'smtp' : 'consola');
      setMsgRecuperacion(d.mensaje || 'Código generado.');
      setPasoRecuperacion(2);
    } catch {
      setErrorRecuperacion('Error de red. Intente de nuevo.');
    } finally {
      setEnviandoCodigo(false);
    }
  };

  const reenviarCodigo = async () => {
    setErrorRecuperacion('');
    setMsgRecuperacion('');
    const c = correoRecuperacion.trim();
    if (!esCorreoConDominioValido(c)) return;
    setEnviandoCodigo(true);
    try {
      const res = await fetch('/api/auth/enviar-codigo-recuperacion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo_usuario: c })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorRecuperacion(d.mensaje || 'No se pudo reenviar el código');
        return;
      }
      setCanalEnvioCodigo(d.envio_por === 'smtp' ? 'smtp' : 'consola');
      setMsgRecuperacion(d.mensaje || 'Se generó un nuevo código.');
      setCodigoRecuperacion('');
      setPasoRecuperacion(2);
    } catch {
      setErrorRecuperacion('Error de red. Intente de nuevo.');
    } finally {
      setEnviandoCodigo(false);
    }
  };

  const validarCodigoRecuperacion = async (e) => {
    e.preventDefault();
    setErrorRecuperacion('');
    setMsgRecuperacion('');
    const c = correoRecuperacion.trim();
    const soloDigitos = String(codigoRecuperacion).replace(/\D/g, '').slice(0, 6);
    if (soloDigitos.length !== 6) {
      setErrorRecuperacion('Ingrese el código de 6 dígitos.');
      return;
    }
    setValidandoCodigo(true);
    try {
      const res = await fetch('/api/auth/verificar-codigo-recuperacion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ correo_usuario: c, codigo: soloDigitos })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorRecuperacion(d.mensaje || 'Código no válido');
        return;
      }
      setMsgRecuperacion(d.mensaje || 'Código verificado.');
      setPasoRecuperacion(3);
    } catch {
      setErrorRecuperacion('Error de red. Intente de nuevo.');
    } finally {
      setValidandoCodigo(false);
    }
  };

  const restablecerConCodigo = async (e) => {
    e.preventDefault();
    setErrorRecuperacion('');
    setMsgRecuperacion('');
    const c = correoRecuperacion.trim();
    const soloDigitos = String(codigoRecuperacion).replace(/\D/g, '').slice(0, 6);
    if (soloDigitos.length !== 6) {
      setErrorRecuperacion('Falta el código. Vuelva al paso anterior.');
      return;
    }
    const pol = validarPoliticaContraseña(nuevaContrasenaRec);
    if (!pol.valida) {
      setErrorRecuperacion(pol.mensaje);
      return;
    }
    if (nuevaContrasenaRec !== confirmarContrasenaRec) {
      setErrorRecuperacion('La contraseña y la confirmación no coinciden.');
      return;
    }
    setRestableciendo(true);
    try {
      const res = await fetch('/api/auth/restablecer-contrasena-codigo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          correo_usuario: c,
          codigo: soloDigitos,
          contraseña_nueva: nuevaContrasenaRec,
          contraseña_confirmacion: confirmarContrasenaRec
        })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorRecuperacion(d.mensaje || 'No se pudo restablecer la contraseña');
        return;
      }
      setMensajeTrasRecuperacion(
        d.mensaje || 'Contraseña actualizada. Ya puede iniciar sesión.'
      );
      cerrarModalRecuperacion();
    } catch {
      setErrorRecuperacion('Error de red. Intente de nuevo.');
    } finally {
      setRestableciendo(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-light flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center h-14 w-14 rounded-xl bg-brand-yellow text-brand-dark font-bold text-xl mb-3">
            M
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">
            MYM <span className="text-brand-yellow">Tecnología</span>
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Inicie sesión para acceder al sistema
          </p>
        </div>

        <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-8">
          <form onSubmit={handleSubmit} className="space-y-5">
            <CampoTextoConValidacion
              id="correo"
              label="Correo electrónico"
              type="email"
              autoComplete="username"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              validate={estadoCorreo}
              placeholder="admin@mymtecnologia.com"
              required
            />
            <CampoContraseñaConVisibilidad
              id="contraseña"
              label="Contraseña"
              value={contraseña}
              onChange={(e) => setContraseña(e.target.value)}
              autoComplete="current-password"
              placeholder="••••••••"
              required
              labelClassName="block text-xs font-medium text-slate-600 mb-1.5"
              wrapperClassName="relative"
              inputClassName="w-full rounded-lg pl-3 pr-12 py-2.5 text-sm focus:outline-none focus:ring-2"
              hint={
                <p className="mt-1 text-[11px] text-slate-500">
                  Mantén pulsado el ícono del ojo para ver la contraseña; al soltar se oculta.
                </p>
              }
            />

            {mensajeTrasRecuperacion && (
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm text-emerald-900">
                {mensajeTrasRecuperacion}
              </div>
            )}

            {error && (
              <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-brand-yellow text-brand-dark py-2.5 text-sm font-semibold shadow-sm hover:bg-yellow-400 transition disabled:opacity-60"
            >
              {submitting ? 'Ingresando…' : 'Iniciar sesión'}
            </button>
            <p className="text-center text-sm">
              <button
                type="button"
                onClick={abrirModalRecuperacion}
                className="text-brand-dark font-medium hover:underline"
              >
                Olvidé mi contraseña
              </button>
            </p>
          </form>
        </div>

        <p className="text-center text-xs text-slate-500 mt-6">
          © {new Date().getFullYear()} MYM Tecnología
        </p>
      </div>

      {modalRecuperacion && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-brand-dark/40 backdrop-blur-sm"
            aria-label="Cerrar"
            onClick={cerrarModalRecuperacion}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="recuperacion-titulo"
            className="relative w-full max-w-md rounded-2xl bg-white p-6 shadow-xl border border-slate-200 max-h-[90vh] overflow-y-auto"
          >
            <h2 id="recuperacion-titulo" className="text-lg font-semibold text-slate-900">
              Recuperar contraseña
            </h2>

            {pasoRecuperacion === 1 && (
              <>
                <p className="mt-2 text-sm text-slate-600">
                  Escriba el <strong>mismo correo</strong> con el que se registró.
                </p>
                <form onSubmit={enviarCodigoAlCorreo} className="mt-4 space-y-3">
                  <CampoTextoConValidacion
                    id="correo-rec"
                    label="Correo registrado"
                    type="email"
                    autoComplete="email"
                    value={correoRecuperacion}
                    onChange={(e) => setCorreoRecuperacion(e.target.value)}
                    validate={estadoCorreo}
                    required
                    labelClassName="block text-xs font-medium text-slate-600 mb-1"
                    inputPaddingY="py-2"
                  />
                  {errorRecuperacion && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                      {errorRecuperacion}
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={cerrarModalRecuperacion}
                      className="btn-modal-dismiss-bordered"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={enviandoCodigo}
                      className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark disabled:opacity-60"
                    >
                      {enviandoCodigo ? 'Enviando…' : 'Enviar código'}
                    </button>
                  </div>
                </form>
              </>
            )}

            {pasoRecuperacion === 2 && (
              <>
                {canalEnvioCodigo === 'smtp' && (
                  <p className="mt-2 text-sm text-slate-600">
                    Revise el correo <span className="font-medium">{correoRecuperacion.trim()}</span>{' '}
                    (y la carpeta <strong>spam</strong>). Introduzca <strong>solo el código</strong> de 6
                    dígitos y pulse <strong>Validar código</strong>.
                  </p>
                )}
                {msgRecuperacion && (
                  <div
                    className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
                      canalEnvioCodigo === 'consola'
                        ? 'border-slate-200 bg-slate-50 text-slate-800'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    }`}
                  >
                    {msgRecuperacion}
                  </div>
                )}
                <form onSubmit={validarCodigoRecuperacion} className="mt-4 space-y-3">
                  <CampoTextoConValidacion
                    id="codigo-rec"
                    label="Código de 6 dígitos"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={codigoRecuperacion}
                    onChange={(e) =>
                      setCodigoRecuperacion(e.target.value.replace(/[^\d]/g, '').slice(0, 6))
                    }
                    validate={estadoCodigo6Digitos}
                    placeholder="000000"
                    required
                    labelClassName="block text-xs font-medium text-slate-600 mb-1"
                    inputPaddingY="py-2"
                    classNameExtra="font-mono tracking-widest"
                  />
                  {errorRecuperacion && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                      {errorRecuperacion}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPasoRecuperacion(1);
                        setErrorRecuperacion('');
                        setMsgRecuperacion('');
                        setCanalEnvioCodigo(null);
                        setCodigoRecuperacion('');
                      }}
                      className="text-sm font-medium text-slate-600 hover:underline"
                    >
                      ← Cambiar correo
                    </button>
                    <button
                      type="button"
                      onClick={reenviarCodigo}
                      disabled={enviandoCodigo}
                      className="text-sm font-medium text-brand-dark hover:underline disabled:opacity-50"
                    >
                      Reenviar código
                    </button>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={cerrarModalRecuperacion}
                      className="btn-modal-dismiss-bordered"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={validandoCodigo}
                      className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark disabled:opacity-60"
                    >
                      {validandoCodigo ? 'Validando…' : 'Validar código'}
                    </button>
                  </div>
                </form>
              </>
            )}

            {pasoRecuperacion === 3 && (
              <>
                <p className="mt-2 text-sm text-slate-600">
                  Código verificado. Escriba su <strong>nueva contraseña</strong> dos veces para
                  confirmarla.
                </p>
                <p className="mt-2 text-xs text-slate-500">{TEXTO_REQUISITOS_CONTRASEÑA}</p>
                {msgRecuperacion && (
                  <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                    {msgRecuperacion}
                  </div>
                )}
                <form onSubmit={restablecerConCodigo} className="mt-4 space-y-3">
                  <CampoContraseñaConVisibilidad
                    id="nueva-pass-rec"
                    label="Nueva contraseña"
                    value={nuevaContrasenaRec}
                    onChange={(e) => setNuevaContrasenaRec(e.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    labelClassName="block text-xs font-medium text-slate-600 mb-1"
                    wrapperClassName="relative"
                    inputClassName="w-full rounded-lg pl-3 pr-12 py-2 text-sm focus:outline-none focus:ring-2"
                    validacion={estadoContraseñaPolitica(nuevaContrasenaRec)}
                  />
                  <CampoContraseñaConVisibilidad
                    id="confirmar-pass-rec"
                    label="Confirmar nueva contraseña"
                    value={confirmarContrasenaRec}
                    onChange={(e) => setConfirmarContrasenaRec(e.target.value)}
                    autoComplete="new-password"
                    minLength={8}
                    required
                    labelClassName="block text-xs font-medium text-slate-600 mb-1"
                    wrapperClassName="relative"
                    inputClassName="w-full rounded-lg pl-3 pr-12 py-2 text-sm focus:outline-none focus:ring-2"
                    validacion={estadoConfirmarContraseña(
                      confirmarContrasenaRec,
                      nuevaContrasenaRec
                    )}
                  />
                  {errorRecuperacion && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                      {errorRecuperacion}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPasoRecuperacion(2);
                        setErrorRecuperacion('');
                        setMsgRecuperacion('');
                        setNuevaContrasenaRec('');
                        setConfirmarContrasenaRec('');
                      }}
                      className="text-sm font-medium text-slate-600 hover:underline"
                    >
                      ← Volver al código
                    </button>
                    <button
                      type="button"
                      onClick={reenviarCodigo}
                      disabled={enviandoCodigo}
                      className="text-sm font-medium text-brand-dark hover:underline disabled:opacity-50"
                    >
                      Reenviar código
                    </button>
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={cerrarModalRecuperacion}
                      className="btn-modal-dismiss-bordered"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={restableciendo}
                      className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark disabled:opacity-60"
                    >
                      {restableciendo ? 'Guardando…' : 'Guardar contraseña'}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
