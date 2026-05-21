import React, { useCallback, useEffect, useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import { MymBrandLogo } from '../components/MymBrandLogo.jsx';

/**
 * Botón flotante para bloquear la pantalla (opaca el contenido).
 * El desbloqueo exige la contraseña del usuario actual, verificada en el servidor.
 */
export function BloqueoPantallaFlotante() {
  const [bloqueado, setBloqueado] = useState(false);
  const [contraseña, setContraseña] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    if (!bloqueado) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [bloqueado]);

  const desbloquear = useCallback(
    async (e) => {
      e.preventDefault();
      setError('');
      const t = getStoredToken();
      if (!t) {
        setError('No hay sesión activa.');
        return;
      }
      if (!String(contraseña).trim()) {
        setError('Ingrese su contraseña.');
        return;
      }
      setEnviando(true);
      try {
        const res = await fetch('/api/auth/verificar-contrasena', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${t}`
          },
          body: JSON.stringify({ contraseña })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.mensaje || 'No se pudo verificar');
        }
        setContraseña('');
        setBloqueado(false);
      } catch (err) {
        setError(err.message || 'Error al verificar');
      } finally {
        setEnviando(false);
      }
    },
    [contraseña]
  );

  return (
    <>
      {!bloqueado && (
        <button
          type="button"
          onClick={() => setBloqueado(true)}
          className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-brand-dark text-brand-yellow shadow-lg ring-2 ring-brand-yellow/40 transition hover:bg-slate-800 hover:ring-brand-yellow/70 focus:outline-none focus:ring-2 focus:ring-brand-yellow focus:ring-offset-2"
          title="Bloquear pantalla"
          aria-label="Bloquear pantalla"
        >
          <svg className="h-7 w-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
            />
          </svg>
        </button>
      )}

      {bloqueado && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bloqueo-pantalla-titulo"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-600/80 bg-brand-dark p-6 text-white shadow-2xl">
            <div className="flex items-start gap-3">
              <MymBrandLogo variant="compact" className="shrink-0" />
              <div>
                <h2 id="bloqueo-pantalla-titulo" className="text-lg font-semibold text-brand-yellow">
                  Pantalla bloqueada
                </h2>
                <p className="mt-2 text-sm text-slate-300">
                  Ingrese la contraseña con la que inició sesión para continuar.
                </p>
              </div>
            </div>
            <form onSubmit={desbloquear} className="mt-5 space-y-4">
              <div>
                <label htmlFor="bloqueo-contrasena" className="sr-only">
                  Contraseña
                </label>
                <input
                  id="bloqueo-contrasena"
                  type="password"
                  autoComplete="current-password"
                  value={contraseña}
                  onChange={(e) => {
                    setContraseña(e.target.value);
                    setError('');
                  }}
                  className="w-full rounded-lg border border-slate-600 bg-slate-900/80 px-3 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-brand-yellow focus:outline-none focus:ring-1 focus:ring-brand-yellow"
                  placeholder="Contraseña"
                  disabled={enviando}
                />
                {error ? <p className="mt-2 text-sm text-rose-300">{error}</p> : null}
              </div>
              <button
                type="submit"
                disabled={enviando}
                className="w-full rounded-lg bg-brand-yellow px-4 py-2.5 text-sm font-semibold text-brand-dark transition hover:bg-amber-300 disabled:opacity-60"
              >
                {enviando ? 'Verificando…' : 'Desbloquear'}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
