// Composants partagés : feuilles modales, confirmation, interrupteurs, sélecteurs, toasts…
import { useEffect, useState, type ReactNode } from 'react';
import { Icon } from './Icon';

export function Sheet({ title, onClose, children, right, z = 50 }: { title: string; onClose: () => void; children: ReactNode; right?: ReactNode; z?: number }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <>
      <div className="backdrop" style={{ zIndex: z }} onClick={onClose} />
      <div className="sheet" style={{ zIndex: z + 1 }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" />
        <div className="sheet-head">
          <button className="btn ghost" style={{ padding: 0, height: 40, minWidth: 64, justifyContent: 'flex-start' }} onClick={onClose}>
            Fermer
          </button>
          <h2>{title}</h2>
          <div style={{ minWidth: 64, display: 'flex', justifyContent: 'flex-end' }}>{right}</div>
        </div>
        {children}
      </div>
    </>
  );
}

export function Confirm({ title, text, confirmLabel = 'Supprimer', danger = true, onConfirm, onClose }: { title: string; text: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onClose: () => void }) {
  return (
    <>
      <div className="backdrop" style={{ zIndex: 80 }} onClick={onClose} />
      <div className="sheet" style={{ zIndex: 81 }} role="alertdialog" aria-modal="true">
        <div className="sheet-handle" />
        <h2 className="title-l" style={{ fontSize: 20, textAlign: 'center', marginTop: 4 }}>{title}</h2>
        <p className="muted" style={{ textAlign: 'center', margin: '8px 0 18px' }}>{text}</p>
        <div className="stack">
          <button className={`btn block ${danger ? 'danger' : ''}`} onClick={() => { onConfirm(); onClose(); }}>{confirmLabel}</button>
          <button className="btn secondary block" onClick={onClose}>Annuler</button>
        </div>
      </div>
    </>
  );
}

export function Progress({ value, color }: { value: number; color?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="progress" role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${v}%`, background: color }} />
    </div>
  );
}

export function Ring({ value, size = 64, label }: { value: number; size?: number; label?: ReactNode }) {
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(100, value));
  const over = value > 100;
  return (
    <div style={{ position: 'relative', width: size, height: size, flex: 'none' }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth="7" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={over ? 'var(--danger)' : 'var(--sage)'} strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dashoffset 0.5s ease' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: size > 70 ? 17 : 13 }}>{label ?? `${Math.round(value)} %`}</div>
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

export function SwitchRow({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="row" style={{ padding: '12px 14px' }}>
      <div className="grow">
        <div style={{ fontWeight: 500 }}>{label}</div>
        {hint && <div className="small muted">{hint}</div>}
      </div>
      <Switch on={on} onChange={onChange} label={label} />
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Stepper({ value, min = 1, max = 12, onChange, suffix }: { value: number; min?: number; max?: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <div className="stepper">
      <button aria-label="Moins" onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <b>{value}{suffix ? ` ${suffix}` : ''}</b>
      <button aria-label="Plus" onClick={() => onChange(Math.min(max, value + 1))}>+</button>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Empty({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <b>{title}</b>
      {text && <div>{text}</div>}
      {children && <div style={{ marginTop: 14 }}>{children}</div>}
    </div>
  );
}

export function Top({ title, eyebrow, right, back }: { title: string; eyebrow?: ReactNode; right?: ReactNode; back?: () => void }) {
  return (
    <div className="top">
      <div className="grow">
        {back && (
          <button className="back" onClick={back}>
            <Icon name="chevronL" size={20} /> Retour
          </button>
        )}
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="title-xl">{title}</h1>
      </div>
      {right}
    </div>
  );
}

// ---------- Toasts ----------
type Toast = { id: number; text: string; error?: boolean; action?: { label: string; run: () => void } };
let toasts: Toast[] = [];
const tl = new Set<(t: Toast[]) => void>();
let tid = 0;

export function toast(text: string, opts: { error?: boolean; action?: Toast['action'] } = {}) {
  const t = { id: ++tid, text, ...opts };
  toasts = [...toasts, t];
  tl.forEach((l) => l(toasts));
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    tl.forEach((l) => l(toasts));
  }, opts.action ? 5000 : 2800);
}

export function Toasts() {
  const [list, setList] = useState<Toast[]>(toasts);
  useEffect(() => {
    tl.add(setList);
    return () => {
      tl.delete(setList);
    };
  }, []);
  return (
    <div className="toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast ${t.error ? 'error' : ''}`}>
          {t.text}
          {t.action && (
            <button
              onClick={() => {
                t.action!.run();
                toasts = toasts.filter((x) => x.id !== t.id);
                tl.forEach((l) => l(toasts));
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

/** Téléchargement / partage d'un fichier (sur iPhone : feuille de partage). */
export async function shareFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const file = new File([blob], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch {
      /* annulé : on retombe sur le téléchargement */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
