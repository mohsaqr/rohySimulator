import { useId, useRef } from 'react';

const PATHS = {
  check: 'M3 8.5 6.5 12 13 4.5',
  warning: 'M8 2 15 14H1ZM8 6.5v3.5M8 12v.4',
  wait: 'M4 2h8M4 14h8M5 2c0 4 6 5 6 6s-6 2-6 6M11 2c0 4-6 5-6 6s6 2 6 6',
  lock: 'M3.5 7.5h9V14h-9ZM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5',
  coarse: 'M2 2h5v5H2ZM9 2h5v5H9ZM2 9h5v5H2ZM9 9h5v5H9Z',
};
/** A small drawn sign. It never stands without a word beside it. */
export const Icon = ({ name }) => <svg className="echo-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d={PATHS[name]} /></svg>;

/** A part of a pane, with its heading. */
export function Panel({ title, className = '', aside = null, children }) {
  const id = useId();
  return (
    <section className={`echo-panel ${className}`} aria-labelledby={id}>
      <div className="echo-panel-head"><h2 id={id}>{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

/**
 * A slider with its name and its value in words. onMove(value, moving): moving while a pointer
 * holds it (the keyboard's steps stand by themselves); onRelease(): the pointer let go.
 */
export function Slider({ label, range: [min, max], step, value, text, help = null, onMove, onRelease = null }) {
  const id = useId(), held = useRef(false);
  const letGo = () => { if (held.current) { held.current = false; onRelease?.(); } };
  return (
    <div className="echo-field echo-slider">
      <label htmlFor={id}>{label}</label>
      <span className="echo-value" aria-hidden="true">{text}</span>
      <input
        id={id} type="range" min={min} max={max} step={step} value={value} aria-valuetext={text} aria-describedby={help ? `${id}-help` : undefined}
        onPointerDown={() => { held.current = true; }} onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo} onBlur={letGo}
        onChange={(e) => onMove(Number(e.target.value), held.current)}
      />
      {help && <p className="echo-help" id={`${id}-help`}>{help}</p>}
    </div>
  );
}

/** A switch: on or off, said by its place, its mark and its state. */
export function Switch({ label, checked, onChange, help = null, large = false }) {
  const id = useId();
  return (
    <div className={`echo-switch-row${large ? ' is-large' : ''}`}>
      <button type="button" role="switch" className="echo-switch" aria-checked={checked} aria-describedby={help ? id : undefined} onClick={() => onChange(!checked)}>
        <span className="echo-switch-track" aria-hidden="true"><span /></span>
        <span className="echo-switch-label">{label}</span>
      </button>
      {help && <p className="echo-help" id={id}>{help}</p>}
    </div>
  );
}

/** One of a few: options [{ value, label }]. */
export function Choice({ label, value, options, onChange }) {
  const name = useId();
  return (
    <fieldset className="echo-field echo-choice">
      <legend>{label}</legend>
      <div className="echo-segments">
        {options.map((o) => (
          <label key={o.value}><input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} /><span>{o.label}</span></label>
        ))}
      </div>
    </fieldset>
  );
}

/** One of many: options [{ value, label, disabled }] or groups [{ label, options }]. */
export function Select({ label, value, options, onChange }) {
  const id = useId(), option = (o) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>;
  return (
    <div className="echo-field echo-select">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (o.options ? <optgroup key={o.label} label={o.label}>{o.options.map(option)}</optgroup> : option(o)))}
      </select>
    </div>
  );
}

/** The bar of a screen: the name, what it is, and what the host puts there. */
export function TopBar({ title, children = null }) {
  return (
    <header className="echo-topbar">
      <svg className="echo-brand-mark" viewBox="0 0 34 34" aria-hidden="true" focusable="false"><path d="M17 6 6.5 24.5a21 21 0 0 0 21 0Z" /><path d="M12 15.5a10 10 0 0 0 10 0M9.3 20.2a15.500 15.500 0 0 0 15.400 0" /></svg>
      {/* (the name is a name: it is the same word in every language) */}
      <div className="echo-brand-copy"><strong>Echoyon</strong><span>{title}</span></div>
      <div className="echo-topbar-actions">{children}</div>
    </header>
  );
}
