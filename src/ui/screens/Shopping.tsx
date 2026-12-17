// Liste de courses automatique, partagée en direct entre les deux téléphones.
import { useMemo, useState } from 'react';
import { useData } from '../../data/store';
import { ENSEIGNES, RAYONS, type Rayon } from '../../data/types';
import * as A from '../../services/actions';
import { addDays, monday, today, weekLabel } from '../../services/dates';
import { euros, fmtQty } from '../../services/nutrition';
import { buildList, listTotals, type ShopLine } from '../../services/shopping';
import { Icon } from '../components/Icon';
import { Empty, Field, Progress, Sheet, SwitchRow, Top, shareFile, toast } from '../components/ui';
import { go } from '../nav';

export function Shopping() {
  const d = useData();
  const thisWeek = monday(today());
  const [week, setWeek] = useState(location.hash.includes('next') ? addDays(thisWeek, 7) : thisWeek);
  const [hideDone, setHideDone] = useState(false);
  const [adding, setAdding] = useState(false);
  const [finish, setFinish] = useState(false);
  const lines = useMemo(() => buildList({ week, plan: d.plan, recipes: d.recipeMap, ings: d.ings, stock: d.stock, checks: d.shopChecks, manual: d.shopManual, prices: d.prices, enseigne: d.settings.enseigne }), [d.version, week]);
  const tot = listTotals(lines);
  const toBuy = lines.filter((l) => !l.pantry && !l.covered);
  const pantry = lines.filter((l) => l.pantry && !l.covered);
  const covered = lines.filter((l) => l.covered);
  const removed = [...d.shopChecks.values()].filter((c) => c.id.startsWith(`${week}|`) && c.removed).length;
  const byRayon = RAYONS.map((r) => ({ ...r, items: toBuy.filter((l) => l.rayon === r.id).sort((a, b) => Number(a.checked) - Number(b.checked)) })).filter((r) => r.items.length);

  const shareText = () => {
    const out = [`🛒 Courses — semaine du ${weekLabel(week)}`, ''];
    for (const r of byRayon) {
      const items = r.items.filter((l) => !l.checked);
      if (!items.length) continue;
      out.push(`${r.emoji} ${r.label}`);
      for (const l of items) out.push(`☐ ${l.name}${qtyText(l) ? ` — ${qtyText(l)}` : ''}`);
      out.push('');
    }
    out.push(`Total estimé : ${euros(tot.remaining)}`);
    return out.join('\n');
  };

  return (
    <div className="screen">
      <Top title="Courses" eyebrow={`Semaine du ${weekLabel(week)}`} right={<button className="icon-btn" aria-label="Partager la liste" onClick={() => shareFile('liste-de-courses.txt', shareText(), 'text/plain')}><Icon name="share" /></button>} />
      <div className="segmented" style={{ marginBottom: 12 }}>
        <button className={week === thisWeek ? 'on' : ''} onClick={() => setWeek(thisWeek)}>Cette semaine</button>
        <button className={week !== thisWeek ? 'on' : ''} onClick={() => setWeek(addDays(thisWeek, 7))}>Semaine prochaine</button>
      </div>

      {lines.length === 0 ? (
        <Empty title="Liste vide" text="Planifie des repas pour cette semaine : la liste se remplit toute seule.">
          <button className="btn" onClick={() => go('planning')}>Ouvrir le planning</button>
        </Empty>
      ) : (
        <>
          <div className="card pad stack">
            <div className="row">
              <div className="grow"><div className="big-num">{tot.done}/{tot.count}</div><div className="small muted">produits dans le panier</div></div>
              <div style={{ textAlign: 'right' }}><div style={{ fontWeight: 700, fontSize: 18 }}>{euros(tot.total)}</div><div className="small muted">estimation · reste {euros(tot.remaining)}</div></div>
            </div>
            <Progress value={tot.count ? (tot.done / tot.count) * 100 : 0} />
            <div className="row small">
              <span className="muted grow">Prix de référence</span>
              <select className="input" style={{ minHeight: 34, padding: '4px 32px 4px 10px', width: 'auto', fontSize: 14 }} value={d.settings.enseigne} onChange={(e) => import('../../data/store').then((m) => m.updateSettings({ enseigne: e.target.value }))}>
                {ENSEIGNES.filter((x) => x !== 'Boulangerie').map((x) => <option key={x}>{x}</option>)}
              </select>
            </div>
            <div className="small muted">Les prix sont des estimations, sauf ceux que vous avez corrigés (Budget → Prix). La liste se recalcule à chaque changement de repas, et se coche en direct sur vos deux téléphones.</div>
          </div>

          <div className="row" style={{ margin: '14px 2px 0', gap: 8 }}>
            <button className="btn secondary grow" onClick={() => setAdding(true)}><Icon name="plus" size={18} />Ajouter</button>
            <button className={`btn ${hideDone ? '' : 'secondary'}`} onClick={() => setHideDone(!hideDone)}>{hideDone ? 'Tout voir' : 'Masquer cochés'}</button>
          </div>

          {byRayon.map((r) => {
            const items = r.items.filter((l) => !hideDone || !l.checked);
            if (!items.length) return null;
            return (
              <div key={r.id}>
                <div className="rayon-head">{r.emoji} {r.label} <span>{r.items.filter((x) => !x.checked).length}</span></div>
                <div className="card list" style={{ overflow: 'hidden' }}>{items.map((l) => <Row key={l.key} l={l} week={week} />)}</div>
              </div>
            );
          })}

          {pantry.length > 0 && (
            <>
              <div className="rayon-head">🧂 Basiques du placard <span>à vérifier</span></div>
              <div className="small muted" style={{ margin: '-4px 2px 8px' }}>Sel, huile, épices… souvent déjà à la maison : coche ce qu’il faut racheter, ou ajoute-les à tes stocks pour qu’ils soient déduits.</div>
              <div className="card list">{pantry.filter((l) => !hideDone || !l.checked).map((l) => <Row key={l.key} l={l} week={week} />)}</div>
            </>
          )}

          {covered.length > 0 && (
            <>
              <div className="rayon-head">🏠 Déjà à la maison <span>{covered.length}</span></div>
              <div className="card list">{covered.map((l) => <div key={l.key} className="shop-row"><span className="grow t">{l.name}</span><span className="q">{fmtQty(l.needed, l.unit, l.ingredient)} en stock</span></div>)}</div>
            </>
          )}

          {removed > 0 && <button className="btn ghost block" style={{ marginTop: 10 }} onClick={() => A.restoreRemoved(week)}>Remettre les {removed} produit{removed > 1 ? 's' : ''} retiré{removed > 1 ? 's' : ''}</button>}
          <button className="btn block" style={{ marginTop: 16 }} onClick={() => setFinish(true)}><Icon name="check" size={18} />J’ai fini mes courses</button>
        </>
      )}
      {adding && <AddSheet week={week} onClose={() => setAdding(false)} />}
      {finish && <FinishSheet week={week} lines={lines} estimate={tot.total} onClose={() => setFinish(false)} />}
    </div>
  );
}

function qtyText(l: ShopLine) {
  if (l.manual) return l.qtyText ?? '';
  return fmtQty(l.toBuy, l.unit, l.ingredient);
}

function Row({ l, week }: { l: ShopLine; week: string }) {
  const d = useData();
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className={`shop-row ${l.checked ? 'done' : ''}`}>
        <button className={`check ${l.checked ? 'on' : ''}`} aria-label={l.checked ? 'Décocher' : 'Cocher'} onClick={() => A.toggleCheck(week, l)}>{l.checked && <Icon name="check" size={14} stroke={3} />}</button>
        <button className="grow" style={{ textAlign: 'left' }} onClick={() => setOpen(!open)}>
          <div className="t" style={{ fontWeight: 500 }}>{l.name}</div>
          <div className="q">{qtyText(l)}{l.fromStock > 0 ? ` · ${fmtQty(l.fromStock, l.unit, l.ingredient)} déjà en stock` : ''}{!l.manual ? ` · ~${euros(l.cost)}${l.realPrice ? '' : '*'}` : ''}</div>
        </button>
        <button className="icon-btn" style={{ width: 34, height: 34 }} aria-label="Retirer de la liste" onClick={() => { A.removeLine(week, l); toast(`${l.name} retiré`, { action: { label: 'Annuler', run: () => (l.manual ? A.addManual(week, l.name, l.rayon, l.qtyText) : A.restoreRemoved(week)) } }); }}><Icon name="close" size={16} /></button>
      </div>
      {open && l.usedIn.length > 0 && (
        <div className="small muted" style={{ padding: '0 14px 12px 50px' }}>
          Pour : {l.usedIn.map((u) => d.recipeMap.get(u.recipeId)?.name).filter(Boolean).join(', ')}
          {l.ingredient?.equivalent && d.ings.get(l.ingredient.equivalent) ? <><br />Équivalent possible : {d.ings.get(l.ingredient.equivalent)!.name}</> : null}
        </div>
      )}
    </div>
  );
}

function AddSheet({ week, onClose }: { week: string; onClose: () => void }) {
  const [name, setName] = useState('');
  const [qty, setQty] = useState('');
  const [rayon, setRayon] = useState<Rayon>('autres');
  return (
    <Sheet title="Ajouter un produit" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; await A.addManual(week, name, rayon, qty); toast('Ajouté'); setName(''); setQty(''); }}>
        <Field label="Produit"><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Café, éponges, yaourts…" /></Field>
        <div className="grid2">
          <Field label="Quantité (facultatif)"><input className="input" value={qty} onChange={(e) => setQty(e.target.value)} placeholder="2 paquets" /></Field>
          <Field label="Rayon"><select className="input" value={rayon} onChange={(e) => setRayon(e.target.value as Rayon)}>{RAYONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></Field>
        </div>
        <button className="btn block" disabled={!name.trim()}>Ajouter à la liste</button>
        <button type="button" className="btn ghost block" onClick={onClose}>Terminé</button>
      </form>
    </Sheet>
  );
}

function FinishSheet({ week, lines, estimate, onClose }: { week: string; lines: ShopLine[]; estimate: number; onClose: () => void }) {
  const d = useData();
  const [amount, setAmount] = useState('');
  const [enseigne, setEnseigne] = useState(d.settings.enseigne);
  const [stock, setStock] = useState(true);
  const checked = lines.filter((l) => l.checked && l.ingredient && !l.pantry).length;
  return (
    <Sheet title="Fin des courses" onClose={onClose}>
      <div className="stack">
        <Field label="Montant réellement payé (€)"><input className="input" inputMode="decimal" placeholder={`Estimation : ${euros(estimate)}`} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label="Enseigne"><select className="input" value={enseigne} onChange={(e) => setEnseigne(e.target.value)}>{ENSEIGNES.map((x) => <option key={x}>{x}</option>)}<option>Autre</option></select></Field>
        <div className="card"><SwitchRow label="Ajouter les produits cochés aux stocks" hint={`${checked} produit${checked > 1 ? 's' : ''} · pense à indiquer les dates limites dans Stocks`} on={stock} onChange={setStock} /></div>
        <button className="btn block" onClick={async () => {
          const n = Number(amount.replace(',', '.'));
          await A.finishShopping(week, lines, Number.isFinite(n) && n > 0 ? n : null, enseigne, stock);
          toast(n > 0 ? `Dépense de ${euros(n)} enregistrée` : 'Courses terminées');
          onClose();
        }}>Valider</button>
      </div>
    </Sheet>
  );
}
