// Menu « Plus » : Stocks, Budget, Sport et nutrition, Profil.
import { useData } from '../../data/store';
import { freshness } from '../../services/stock';
import { Icon } from '../components/Icon';
import { Top } from '../components/ui';
import { go, openAssistant, type Route } from '../nav';

export function More() {
  const d = useData();
  const urgent = d.stock.filter((s) => ['expired', 'urgent', 'soon'].includes(freshness(s).level)).length;
  const items: { r: Route; icon: string; title: string; sub: string }[] = [
    { r: 'stocks', icon: '🧊', title: 'Stocks et restes', sub: urgent ? `${urgent} produit${urgent > 1 ? 's' : ''} à consommer vite` : `${d.stock.length} produit${d.stock.length > 1 ? 's' : ''}` },
    { r: 'budget', icon: '💶', title: 'Budget', sub: `${d.settings.budgetMin} – ${d.settings.budgetMax} € par semaine` },
    { r: 'sport', icon: '🏃', title: 'Sport et nutrition', sub: 'Repas avant / après l’effort, récupération' },
    { r: 'profil', icon: '👤', title: 'Profil et foyer', sub: 'Allergies, goûts, partage, notifications' },
  ];
  return (
    <div className="screen">
      <Top title="Plus" />
      <div className="card list">
        {items.map((i) => (
          <button key={i.r} className="list-btn" onClick={() => go(i.r)}>
            <span style={{ fontSize: 26 }}>{i.icon}</span>
            <div className="grow"><div style={{ fontWeight: 650 }}>{i.title}</div><div className="small muted">{i.sub}</div></div>
            <Icon name="chevronR" size={18} />
          </button>
        ))}
      </div>
      <button className="card pad row" style={{ marginTop: 14, width: '100%', textAlign: 'left' }} onClick={() => openAssistant()}>
        <span style={{ fontSize: 26 }}>✨</span>
        <div className="grow"><div style={{ fontWeight: 650 }}>Assistant</div><div className="small muted">Demandez en français : remplacer un repas, une semaine à 80 €…</div></div>
        <Icon name="chevronR" size={18} />
      </button>
    </div>
  );
}
