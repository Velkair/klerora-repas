// Menu « Plus » : Stocks, Budget, Sport et nutrition, Profil.
import { useData } from '../../data/store';
import { freshness } from '../../services/stock';
import { Icon } from '../components/Icon';
import { Top } from '../components/ui';
import { useSync } from '../components/SyncBadge';
import { go, openAssistant, type Route } from '../nav';

export function More() {
  const d = useData();
  const sync = useSync();
  const urgent = d.stock.filter((s) => ['expired', 'urgent', 'soon'].includes(freshness(s).level)).length;
  const items: { r: Route; icon: string; title: string; sub: string }[] = [
    { r: 'stocks', icon: 'box', title: 'Stocks et restes', sub: urgent ? `${urgent} produit${urgent > 1 ? 's' : ''} à consommer vite` : `${d.stock.length} produit${d.stock.length > 1 ? 's' : ''}` },
    { r: 'budget', icon: 'euro', title: 'Budget', sub: `${d.settings.budgetMin} – ${d.settings.budgetMax} € par semaine` },
    { r: 'sport', icon: 'run', title: 'Sport et nutrition', sub: 'Repas avant / après l’effort, récupération' },
    { r: 'profil', icon: 'settings', title: 'Réglages', sub: 'Code foyer, synchronisation, allergies, goûts, notifications' },
  ];
  return (
    <div className="screen">
      <Top title="Plus" assistant={false} />
      <button className="card pad row" style={{ width: '100%', textAlign: 'left', marginBottom: 14 }} onClick={() => go('profil')}>
        <span className="ico-round gold"><Icon name="people" size={20} /></span>
        <div className="grow">
          <div className="eyebrow" style={{ marginBottom: 2 }}>Code de synchronisation</div>
          <div className="code" style={{ fontSize: 22, textAlign: 'left' }}>{sync.household?.code ?? 'Foyer non partagé'}</div>
          <div className="small muted">{sync.household ? 'Touchez pour inviter ou afficher le QR code' : 'Touchez pour créer ou rejoindre un foyer'}</div>
        </div>
        <Icon name="chevronR" size={18} />
      </button>
      <div className="card list">
        {items.map((i) => (
          <button key={i.r} className="list-btn" onClick={() => go(i.r)}>
            <span className="ico-round gold"><Icon name={i.icon} size={20} /></span>
            <div className="grow"><div className="rname">{i.title}</div><div className="small muted">{i.sub}</div></div>
            <Icon name="chevronR" size={18} />
          </button>
        ))}
      </div>
      <button className="card pad row" style={{ marginTop: 14, width: '100%', textAlign: 'left' }} onClick={() => openAssistant()}>
        <span className="logo"><Icon name="sparkle" size={20} /></span>
        <div className="grow"><div className="rname">Assistant</div><div className="small muted">Demandez en français : remplacer un repas, une semaine à 80 €…</div></div>
        <Icon name="chevronR" size={18} />
      </button>
    </div>
  );
}
