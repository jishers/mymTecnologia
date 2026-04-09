import React from 'react';
import { clasesBordeCampo } from '../utils/validacionVisualCampos.js';

/**
 * Input de texto/email con borde y mensaje según función validate(value).
 * @param {(v: string) => { estado: 'neutral'|'valid'|'invalid', mensaje: string }} validate
 */
export function CampoTextoConValidacion({
  id,
  label,
  value,
  onChange,
  type = 'text',
  validate,
  autoComplete,
  placeholder,
  required = false,
  inputMode,
  maxLength,
  labelClassName = 'block text-xs font-medium text-slate-600 mb-1.5',
  wrapperClassName = '',
  inputPaddingY = 'py-2.5',
  classNameExtra = '',
  name
}) {
  const { estado, mensaje } = validate(value);
  const borde = clasesBordeCampo(estado);

  return (
    <div className={wrapperClassName}>
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        inputMode={inputMode}
        maxLength={maxLength}
        aria-invalid={estado === 'invalid'}
        className={`w-full rounded-lg px-3 ${inputPaddingY} text-sm focus:outline-none focus:ring-2 ${borde} ${classNameExtra}`}
      />
      {mensaje ? (
        <p
          className={`mt-1 text-[11px] ${
            estado === 'invalid'
              ? 'text-rose-600'
              : estado === 'valid'
                ? 'text-emerald-700'
                : 'text-slate-500'
          }`}
        >
          {mensaje}
        </p>
      ) : null}
    </div>
  );
}
