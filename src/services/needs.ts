// Besoins énergétiques INDICATIFS (équation de Mifflin-St Jeor × niveau d'activité).
// Ce n'est pas un avis médical : ces chiffres servent seulement de repère et sont
// modifiables. Pour un besoin médical, demander à un médecin ou un diététicien.
import { ACTIVITIES, type Person } from '../data/types';

export interface Needs {
  kcal: number;
  protMin: number;
  protMax: number;
}

export function estimateNeeds(p: Person): Needs {
  const bmr = 10 * p.weight + 6.25 * p.height - 5 * p.age + (p.sex === 'homme' ? 5 : -161);
  const factor = ACTIVITIES.find((a) => a.id === p.activity)?.factor ?? 1.375;
  let kcal = bmr * factor;
  if (p.goal === 'perte') kcal *= 0.9; // déficit modéré, jamais drastique
  if (p.goal === 'muscle') kcal *= 1.08;
  // Protéines : repères courants de 0,83 g/kg (adulte) à 1,2–1,6 g/kg pour les sportifs
  const sporty = p.activity === 'actif' || p.activity === 'tres-actif' || p.goal === 'muscle' || p.goal === 'performance';
  return {
    kcal: Math.round(kcal / 10) * 10,
    protMin: Math.round(p.weight * (sporty ? 1.2 : 0.83)),
    protMax: Math.round(p.weight * (sporty ? 1.6 : 1.2)),
  };
}

/** Part indicative des besoins couverte par déjeuner + dîner (le reste : petit-déjeuner, collations). */
export const MAIN_MEALS_SHARE = 0.65;

export const NEEDS_DISCLAIMER =
  'Estimation indicative (formule de Mifflin-St Jeor), pas un avis médical. Les besoins réels varient selon chaque personne : en cas de pathologie, de grossesse ou d’objectif précis, demande l’avis d’un médecin ou d’un diététicien.';
