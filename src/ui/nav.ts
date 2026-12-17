// Navigation par l'adresse (#planning, #courses…) et fenêtres globales (fiche recette, assistant).
import { useSyncExternalStore } from 'react';
import type { Slot } from '../data/types';

export type Route = 'accueil' | 'planning' | 'recettes' | 'courses' | 'plus' | 'stocks' | 'budget' | 'sport' | 'profil';
export const ROUTES: Route[] = ['accueil', 'planning', 'recettes', 'courses', 'plus', 'stocks', 'budget', 'sport', 'profil'];

export interface Overlay {
  recipe?: { id: string; date?: string; slot?: Slot };
  picker?: { date: string; slot: Slot };
  assistant?: { prompt?: string };
  editor?: { id?: string; fromId?: string };
  cook?: { id: string; servings: number };
  schedule?: { id: string };
}

let overlay: Overlay = {};
const ls = new Set<() => void>();
const emit = () => ls.forEach((l) => l());

let inviteCode: string | null = null;
function readInvite() {
  const m = location.hash.match(/rejoindre=(FOYER-[A-Z0-9]{6})/i);
  if (m) {
    inviteCode = m[1].toUpperCase();
    history.replaceState(null, '', `${location.pathname}#profil`);
  }
}
readInvite();
window.addEventListener('hashchange', readInvite);
/** Code foyer reçu par lien d'invitation (conservé jusqu'à ce que le foyer soit rejoint). */
export function takeInviteCode(): string | null {
  return inviteCode;
}
export function clearInviteCode() {
  inviteCode = null;
}

function readRoute(): Route {
  const h = location.hash.replace('#', '').split('?')[0] as Route;
  return ROUTES.includes(h) ? h : 'accueil';
}

let route = readRoute();
window.addEventListener('hashchange', () => {
  route = readRoute();
  overlay = {};
  window.scrollTo(0, 0);
  emit();
});

export function go(r: Route) {
  if (location.hash !== `#${r}`) location.hash = r;
  else window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function open(o: Overlay) {
  overlay = { ...overlay, ...o };
  emit();
}

export function close(key: keyof Overlay) {
  overlay = { ...overlay, [key]: undefined };
  emit();
}

const sub = (l: () => void) => {
  ls.add(l);
  return () => {
    ls.delete(l);
  };
};

export const useRoute = () => useSyncExternalStore(sub, () => route);
export const useOverlay = () => useSyncExternalStore(sub, () => overlay);

export const openRecipe = (id: string, date?: string, slot?: Slot) => open({ recipe: { id, date, slot } });
export const openPicker = (date: string, slot: Slot) => open({ picker: { date, slot } });
export const openAssistant = (prompt?: string) => open({ assistant: { prompt } });
export const openEditor = (id?: string, fromId?: string) => open({ editor: { id, fromId } });
export const openCook = (id: string, servings: number) => open({ cook: { id, servings } });
export const openSchedule = (id: string) => open({ schedule: { id } });

// Questionnaire relancé depuis les réglages (modification du profil)
let reconfigure = false;
export function startQuestionnaire() {
  reconfigure = true;
  window.scrollTo(0, 0);
  emit();
}
export function endQuestionnaire() {
  reconfigure = false;
  location.hash = 'accueil';
  emit();
}
export const useReconfigure = () => useSyncExternalStore(sub, () => reconfigure);
