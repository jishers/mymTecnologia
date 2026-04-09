import React, { useCallback, useState } from 'react';
import { clasesBordeCampo } from '../utils/validacionVisualCampos.js';

function IconoOjoAbierto() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
      />
    </svg>
  );
}

function IconoOjoCerrado() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className="h-5 w-5"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
      />
    </svg>
  );
}

/**
 * Contraseña visible solo mientras se mantiene pulsado el ícono; al soltar se oculta.
 */
export function CampoContraseñaConVisibilidad({
  id,
  label,
  value,
  onChange,
  autoComplete = 'new-password',
  minLength,
  required = false,
  placeholder,
  hint = null,
  /** { estado: 'neutral'|'valid'|'invalid', mensaje: string } */
  validacion = null,
  labelClassName = 'block text-xs font-medium text-slate-600',
  inputClassName = 'w-full rounded-lg pl-3 pr-12 py-2 text-sm focus:outline-none focus:ring-2',
  wrapperClassName = 'mt-1 relative'
}) {
  const [visible, setVisible] = useState(false);
  const estadoVal = validacion?.estado ?? 'neutral';
  const borde = clasesBordeCampo(estadoVal);
  const inputClasses = `${inputClassName} ${borde}`.trim();

  const handleMostrarMientrasPulsado = useCallback((e) => {
    e.preventDefault();
    setVisible(true);
    const ocultar = () => {
      setVisible(false);
      window.removeEventListener('pointerup', ocultar);
      window.removeEventListener('pointercancel', ocultar);
    };
    window.addEventListener('pointerup', ocultar);
    window.addEventListener('pointercancel', ocultar);
  }, []);

  return (
    <div>
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
      <div className={wrapperClassName}>
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          minLength={minLength}
          required={required}
          placeholder={placeholder}
          aria-invalid={estadoVal === 'invalid'}
          className={inputClasses}
        />
        <button
          type="button"
          tabIndex={-1}
          onPointerDown={handleMostrarMientrasPulsado}
          className="absolute right-1 top-1/2 -translate-y-1/2 flex h-9 w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-700 active:bg-slate-200 select-none touch-manipulation"
          aria-label="Mantén pulsado para ver la contraseña"
          title="Mantén pulsado para ver la contraseña"
        >
          {visible ? <IconoOjoAbierto /> : <IconoOjoCerrado />}
        </button>
      </div>
      {hint}
      {validacion?.mensaje ? (
        <p
          className={`mt-1 text-[11px] ${
            estadoVal === 'invalid'
              ? 'text-rose-600'
              : estadoVal === 'valid'
                ? 'text-emerald-700'
                : 'text-slate-500'
          }`}
        >
          {validacion.mensaje}
        </p>
      ) : null}
    </div>
  );
}
