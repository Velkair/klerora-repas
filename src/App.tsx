// Coquille de l'app : thème, onglets, écrans, fenêtres globales, rappels en arrière-plan.
import { useEffect } from 'react';
import { useData } from './data/store';
import * as A from './services/actions';
import { computeNotifs } from './services/notifs';
import { Icon } from './ui/components/Icon';
import { AssistantSheet } from './ui/components/Assistant';
import { EditorSheet, LeftoverHost, PickerSheet, RecipeSheet } from './ui/components/recipe';
import { Toasts } from './ui/components/ui';
import { go, openAssistant, useReconfigure, useRoute, type Route } from './ui/nav';
import { Budget } from './ui/screens/Budget';
import { Home } from './ui/screens/Home';
import { More } from './ui/screens/More';
import { Onboarding } from './ui/screens/Onboarding';
import { Planning } from './ui/screens/Planning';
import { Profile } from './ui/screens/Profile';
import { Recipes } from './ui/screens/Recipes';
import { Shopping } from './ui/screens/Shopping';
import { Sport } from './ui/screens/Sport';
import { Stock } from './ui/screens/Stock';

const TABS: { key: Route; label: string; icon: string; also?: Route[] }[] = [
  { key: 'accueil', label: 'Accueil', icon: 'home' },
  { key: 'planning', label: 'Planning', icon: 'calendar' },
  { key: 'recettes', label: 'Recettes', icon: 'book' },
  { key: 'courses', label: 'Courses', icon: 'cart' },
  { key: 'plus', label: 'Plus', icon: 'more', also: ['stocks', 'budget', 'sport', 'profil'] },
];

function useTheme(theme: 'auto' | 'clair' | 'sombre') {
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'sombre' || (theme === 'auto' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'sombre' : 'clair';
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#0D1411' : '#F5F2EB'));
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

/** Recalcule les rappels à venir quand le planning, les stocks ou les réglages changent. */
function useNotifSync() {
  const d = useData();
  useEffect(() => {
    if (!d.ready || !d.settings.onboarded) return;
    const t = setTimeout(() => {
      void A.syncNotifs(computeNotifs(d.settings, d.plan, d.recipeMap, d.ings, d.stock));
    }, 2500);
    return () => clearTimeout(t);
  }, [d.version]);
}

export default function App() {
  const d = useData();
  const route = useRoute();
  const reconfigure = useReconfigure();
  useTheme(d.settings.theme);
  useNotifSync();

  if (!d.ready) return <div className="loader"><div className="ring" /></div>;
  if (!d.settings.onboarded || reconfigure) return (<><Onboarding edit={d.settings.onboarded && reconfigure} /><Toasts /><div className="status-scrim" /></>);

  return (
    <div className="app">
      {route === 'accueil' && <Home />}
      {route === 'planning' && <Planning />}
      {route === 'recettes' && <Recipes />}
      {route === 'courses' && <Shopping />}
      {route === 'plus' && <More />}
      {route === 'stocks' && <Stock />}
      {route === 'budget' && <Budget />}
      {route === 'sport' && <Sport />}
      {route === 'profil' && <Profile />}

      {route !== 'accueil' && (
        <button className="assistant-fab" aria-label="Assistant" onClick={() => openAssistant()}><Icon name="sparkle" size={24} /></button>
      )}

      <RecipeSheet />
      <PickerSheet />
      <EditorSheet />
      <AssistantSheet />
      <LeftoverHost />
      <Toasts />
      <div className="status-scrim" />
      <nav className="tabbar" aria-label="Navigation principale">
        {TABS.map((t) => {
          const active = route === t.key || t.also?.includes(route);
          return (
            <button key={t.key} className={`tab ${active ? 'active' : ''}`} aria-current={active ? 'page' : undefined} onClick={() => go(t.key)}>
              <Icon name={t.icon} size={24} stroke={active ? 2.3 : 1.8} />
              {t.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
