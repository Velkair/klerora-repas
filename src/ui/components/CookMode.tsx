// Mode cuisine : plein écran, étapes en grand, minuteurs détectés dans le texte, écran maintenu allumé.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useData } from '../../data/store';
import { fmtQty, scaleQty } from '../../services/nutrition';
import { close, useOverlay } from '../nav';
import { Icon } from './Icon';
import { findTimers } from '../../services/timers';
import { toast } from './ui';

function fmt(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function chime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.35, 0.7].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = i === 2 ? 1046 : 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.32);
    });
  } catch {
    /* son indisponible */
  }
}

interface Timer {
  id: number;
  label: string;
  end: number;
  total: number;
  done?: boolean;
}

export function CookMode() {
  const ov = useOverlay();
  const d = useData();
  const o = ov.cook;
  const r = o ? d.recipeMap.get(o.id) : undefined;
  const [i, setI] = useState(-1); // -1 = mise en place
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [timers, setTimers] = useState<Timer[]>([]);
  const [, tick] = useState(0);
  const lock = useRef<{ release: () => Promise<void> } | null>(null);
  const touch = useRef(0);

  // Écran maintenu allumé pendant la cuisine
  useEffect(() => {
    if (!o) return;
    setI(-1);
    setChecked(new Set());
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const req = () => nav.wakeLock?.request('screen').then((l) => { lock.current = l; }).catch(() => undefined);
    void req();
    const vis = () => { if (document.visibilityState === 'visible') void req(); };
    document.addEventListener('visibilitychange', vis);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('visibilitychange', vis);
      void lock.current?.release().catch(() => undefined);
      lock.current = null;
      document.body.style.overflow = '';
    };
  }, [o?.id]);

  // Minuteurs
  useEffect(() => {
    if (!timers.some((t) => !t.done)) return;
    const h = setInterval(() => {
      const now = Date.now();
      let fired = false;
      setTimers((list) => list.map((t) => {
        if (!t.done && now >= t.end) {
          fired = true;
          return { ...t, done: true };
        }
        return t;
      }));
      if (fired) {
        chime();
        toast('⏰ Minuteur terminé');
      }
      tick((x) => x + 1);
    }, 500);
    return () => clearInterval(h);
  }, [timers]);

  const steps = r?.steps ?? [];
  const stepTimers = useMemo(() => (i >= 0 && steps[i] ? findTimers(steps[i]) : []), [i, steps]);
  if (!o || !r) return null;
  const servings = o.servings;
  const exit = () => close('cook');
  const go = (n: number) => setI(Math.max(-1, Math.min(steps.length, n)));
  const progress = ((i + 1) / (steps.length + 1)) * 100;

  return (
    <div
      className="cook"
      role="dialog"
      aria-modal="true"
      aria-label={`Mode cuisine : ${r.name}`}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 70) go(i + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="cook-top">
        <button className="cook-close" onClick={exit} aria-label="Quitter le mode cuisine"><Icon name="close" size={20} /></button>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="eyebrow" style={{ marginBottom: 2 }}>Mode cuisine · {servings} pers.</div>
          <div className="cook-name ellipsis">{r.name}</div>
        </div>
      </div>
      <div className="cook-progress"><i style={{ width: `${progress}%` }} /></div>

      <div className="cook-body">
        {i === -1 && (
          <>
            <div className="eyebrow">Mise en place</div>
            <h2 className="cook-title">Rassemblez les ingrédients</h2>
            <div className="cook-list">
              {r.ingredients.map((ri, k) => {
                const ing = d.ings.get(ri.id);
                const on = checked.has(k);
                return (
                  <button key={k} className={`cook-ing ${on ? 'on' : ''}`} onClick={() => { const n = new Set(checked); if (on) n.delete(k); else n.add(k); setChecked(n); }}>
                    <span className={`check ${on ? 'on' : ''}`}>{on && <Icon name="check" size={14} stroke={3} />}</span>
                    <span className="grow">{ing?.name ?? ri.id}</span>
                    <b>{ing ? fmtQty(scaleQty(ri.qty, r.servings, servings), ing.unit, ing) : ri.qty}</b>
                  </button>
                );
              })}
            </div>
          </>
        )}
        {i >= 0 && i < steps.length && (
          <>
            <div className="eyebrow">Étape {i + 1} sur {steps.length}</div>
            <p className="cook-step">{steps[i]}</p>
            {stepTimers.length > 0 && (
              <div className="row" style={{ flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
                {stepTimers.map((t) => (
                  <button key={t.label} className="cook-timer-btn" onClick={() => setTimers((l) => [...l, { id: Date.now(), label: `${t.label} · étape ${i + 1}`, end: Date.now() + t.seconds * 1000, total: t.seconds }])}>
                    <Icon name="clock" size={18} />Minuteur {t.label}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {i === steps.length && (
          <div style={{ textAlign: 'center', paddingTop: 40 }}>
            <div style={{ fontSize: 64 }}>{r.emoji}</div>
            <h2 className="cook-title">Bon appétit !</h2>
            <p className="cook-muted">{r.keep ?? ''}</p>
            <button className="cook-primary" style={{ marginTop: 18 }} onClick={exit}>Terminer</button>
          </div>
        )}
      </div>

      {timers.length > 0 && (
        <div className="cook-timers">
          {timers.map((t) => {
            const left = Math.max(0, Math.round((t.end - Date.now()) / 1000));
            return (
              <div key={t.id} className={`cook-timer ${t.done ? 'done' : ''}`}>
                <b>{t.done ? 'Terminé' : fmt(left)}</b>
                <span className="ellipsis">{t.label}</span>
                <button aria-label="Retirer le minuteur" onClick={() => setTimers((l) => l.filter((x) => x.id !== t.id))}><Icon name="close" size={14} /></button>
              </div>
            );
          })}
        </div>
      )}

      {i < steps.length && (
        <div className="cook-nav">
          <button className="cook-secondary" disabled={i === -1} onClick={() => go(i - 1)}><Icon name="chevronL" size={20} />Précédent</button>
          <button className="cook-primary" onClick={() => go(i + 1)}>{i === -1 ? 'Commencer' : i === steps.length - 1 ? 'Terminer' : 'Suivant'}<Icon name="chevronR" size={20} /></button>
        </div>
      )}
    </div>
  );
}
