// Modèle de données de Klerora - Repas.
// Les données « catalogue » (ingrédients, recettes de base) sont livrées avec l'app.
// Les données du foyer (profil, planning, stocks, courses, budget…) sont synchronisées.

export type Unit = 'g' | 'ml' | 'pc';

export type Rayon =
  | 'fruits-legumes' | 'viandes' | 'poissons' | 'laitiers' | 'epicerie'
  | 'feculents' | 'surgeles' | 'boulangerie' | 'boissons' | 'autres';

export const RAYONS: { id: Rayon; label: string; emoji: string }[] = [
  { id: 'fruits-legumes', label: 'Fruits et légumes', emoji: '🥕' },
  { id: 'viandes', label: 'Viandes', emoji: '🥩' },
  { id: 'poissons', label: 'Poissons', emoji: '🐟' },
  { id: 'laitiers', label: 'Produits laitiers', emoji: '🧀' },
  { id: 'epicerie', label: 'Épicerie', emoji: '🫙' },
  { id: 'feculents', label: 'Féculents', emoji: '🍝' },
  { id: 'surgeles', label: 'Surgelés', emoji: '🧊' },
  { id: 'boulangerie', label: 'Boulangerie', emoji: '🥖' },
  { id: 'boissons', label: 'Boissons', emoji: '🧃' },
  { id: 'autres', label: 'Autres', emoji: '🛒' },
];

/** Les 14 allergènes à déclaration obligatoire (règlement UE 1169/2011). */
export type Allergen =
  | 'gluten' | 'crustaces' | 'oeufs' | 'poisson' | 'arachides' | 'soja' | 'lait'
  | 'fruits-a-coque' | 'celeri' | 'moutarde' | 'sesame' | 'sulfites' | 'lupin' | 'mollusques';

export const ALLERGENS: { id: Allergen; label: string }[] = [
  { id: 'gluten', label: 'Gluten' },
  { id: 'crustaces', label: 'Crustacés' },
  { id: 'oeufs', label: 'Œufs' },
  { id: 'poisson', label: 'Poisson' },
  { id: 'arachides', label: 'Arachides' },
  { id: 'soja', label: 'Soja' },
  { id: 'lait', label: 'Lait' },
  { id: 'fruits-a-coque', label: 'Fruits à coque' },
  { id: 'celeri', label: 'Céleri' },
  { id: 'moutarde', label: 'Moutarde' },
  { id: 'sesame', label: 'Sésame' },
  { id: 'sulfites', label: 'Sulfites' },
  { id: 'lupin', label: 'Lupin' },
  { id: 'mollusques', label: 'Mollusques' },
];

export type Intolerance = 'lactose' | 'gluten' | 'alcool-cuisson';
export const INTOLERANCES: { id: Intolerance; label: string; hint: string }[] = [
  { id: 'lactose', label: 'Lactose', hint: 'Exclut les produits laitiers' },
  { id: 'gluten', label: 'Gluten (sensibilité)', hint: 'Exclut blé, avoine, orge…' },
  { id: 'alcool-cuisson', label: 'Alcool en cuisine', hint: 'Exclut les plats au vin' },
];

/** Nature d'un ingrédient, utilisée pour les régimes alimentaires. */
export type Kind = 'boeuf' | 'volaille' | 'porc' | 'agneau' | 'poisson' | 'fruits-de-mer' | 'oeuf' | 'laitier' | 'miel' | 'alcool' | 'vegetal';

export interface Ingredient {
  id: string;
  name: string;
  unit: Unit;
  /** Poids d'une pièce (unité « pc »), en grammes. */
  gPerUnit?: number;
  /** Densité (g par ml) pour les liquides ; 1 par défaut. */
  density?: number;
  rayon: Rayon;
  /** Prix estimé : € par kg (g), € par litre (ml) ou € par pièce (pc). */
  price: number;
  enseigne: string;
  /** Valeurs pour 100 g : kcal, protéines, glucides, lipides, fibres. */
  nutri: [number, number, number, number, number];
  allergens?: Allergen[];
  kind?: Kind;
  /** Mois de pleine saison en France (fruits et légumes). */
  months?: number[];
  /** Produit de placard (sel, huile, épices) : souvent déjà à la maison. */
  pantry?: boolean;
  /** Équivalent possible (souvent moins cher ou plus disponible). */
  equivalent?: string;
  /** Ingrédient créé par le foyer : valeurs non vérifiées. */
  custom?: boolean;
  updatedAt?: number;
}

export type Cuisine =
  | 'francaise' | 'italienne' | 'mediterraneenne' | 'asiatique' | 'japonaise'
  | 'chinoise' | 'mexicaine' | 'orientale' | 'indienne' | 'monde';

export const CUISINES: { id: Cuisine; label: string; emoji: string; hue: number }[] = [
  { id: 'francaise', label: 'Française', emoji: '🥖', hue: 210 },
  { id: 'italienne', label: 'Italienne', emoji: '🍝', hue: 8 },
  { id: 'mediterraneenne', label: 'Méditerranéenne', emoji: '🫒', hue: 85 },
  { id: 'asiatique', label: 'Asiatique', emoji: '🥢', hue: 30 },
  { id: 'japonaise', label: 'Japonaise', emoji: '🍣', hue: 350 },
  { id: 'chinoise', label: 'Chinoise', emoji: '🥡', hue: 0 },
  { id: 'mexicaine', label: 'Mexicaine', emoji: '🌮', hue: 45 },
  { id: 'orientale', label: 'Orientale', emoji: '🧆', hue: 25 },
  { id: 'indienne', label: 'Indienne', emoji: '🍛', hue: 38 },
  { id: 'monde', label: 'Cuisine du monde', emoji: '🌍', hue: 160 },
];

export type MealType = 'dejeuner' | 'diner' | 'petitdej' | 'collation';
export type Equipment = 'four' | 'plaques' | 'micro-ondes' | 'mixeur' | 'robot' | 'airfryer' | 'autocuiseur' | 'wok';
export const EQUIPMENTS: { id: Equipment; label: string }[] = [
  { id: 'plaques', label: 'Plaques de cuisson' },
  { id: 'four', label: 'Four' },
  { id: 'micro-ondes', label: 'Micro-ondes' },
  { id: 'mixeur', label: 'Mixeur / blender' },
  { id: 'robot', label: 'Robot cuiseur' },
  { id: 'airfryer', label: 'Air fryer' },
  { id: 'autocuiseur', label: 'Autocuiseur' },
  { id: 'wok', label: 'Wok' },
];

/** Étiquettes choisies à la main (les autres filtres sont calculés). */
export type ManualTag = 'gourmand' | 'familial' | 'batch';

export type MainProtein = 'boeuf' | 'volaille' | 'porc' | 'agneau' | 'poisson' | 'fruits-de-mer' | 'oeuf' | 'vegetal';

export interface RecipeIngredient {
  id: string;
  qty: number;
  note?: string;
}

export interface Recipe {
  id: string;
  name: string;
  desc: string;
  cuisine: Cuisine;
  emoji: string;
  /** Nombre de portions pour les quantités indiquées. */
  servings: number;
  prep: number;
  cook: number;
  ingredients: RecipeIngredient[];
  steps: string[];
  meals: MealType[];
  tags: ManualTag[];
  protein: MainProtein;
  equipment?: Equipment[];
  /** Conseil de conservation des restes. */
  keep?: string;
  /** Recette créée ou modifiée par le foyer. */
  custom?: boolean;
  /** Recette de base masquée par le foyer. */
  hidden?: boolean;
  /** Recette de base dont celle-ci est une variante modifiée. */
  baseId?: string;
  updatedAt?: number;
}

export type Sex = 'femme' | 'homme';
export type Activity = 'sedentaire' | 'leger' | 'modere' | 'actif' | 'tres-actif';
export const ACTIVITIES: { id: Activity; label: string; factor: number }[] = [
  { id: 'sedentaire', label: 'Sédentaire', factor: 1.2 },
  { id: 'leger', label: 'Léger (1–2 séances / sem.)', factor: 1.375 },
  { id: 'modere', label: 'Modéré (3–4 séances / sem.)', factor: 1.55 },
  { id: 'actif', label: 'Actif (5–6 séances / sem.)', factor: 1.725 },
  { id: 'tres-actif', label: 'Très actif (quotidien, physique)', factor: 1.9 },
];

export type Goal = 'forme' | 'perte' | 'muscle' | 'performance';
export const GOALS: { id: Goal; label: string }[] = [
  { id: 'forme', label: 'Rester en forme et bien manger' },
  { id: 'perte', label: 'Perdre un peu de poids' },
  { id: 'muscle', label: 'Prendre du muscle' },
  { id: 'performance', label: 'Performance sportive' },
];

export interface Person {
  id: string;
  name: string;
  sex: Sex;
  age: number;
  height: number; // cm
  weight: number; // kg
  activity: Activity;
  goal: Goal;
  updatedAt?: number;
}

export type Diet = 'omnivore' | 'flexitarien' | 'pescetarien' | 'vegetarien' | 'vegan' | 'sans-porc';
export const DIETS: { id: Diet; label: string }[] = [
  { id: 'omnivore', label: 'Aucun régime particulier' },
  { id: 'flexitarien', label: 'Flexitarien (moins de viande)' },
  { id: 'pescetarien', label: 'Pescétarien' },
  { id: 'vegetarien', label: 'Végétarien' },
  { id: 'sans-porc', label: 'Sans porc' },
];

export interface NotifSettings {
  enabled: boolean;
  prep: boolean;
  prepLunch: string; // HH:MM
  prepDinner: string;
  shopping: boolean;
  shoppingDay: number; // 0 = dimanche … 6 = samedi
  shoppingTime: string;
  thaw: boolean;
  expiry: boolean;
  planning: boolean;
  planningDay: number;
  planningTime: string;
}

export interface TrainingDay {
  weekday: number; // 0 = dimanche
  type: string;
  minutes: number;
  long: boolean;
}

export interface HouseholdSettings {
  id: 'foyer';
  onboarded: boolean;
  householdName: string;
  servings: number;
  budgetMin: number;
  budgetMax: number;
  diet: Diet;
  allergies: Allergen[];
  intolerances: Intolerance[];
  likes: string[]; // ids d'ingrédients
  dislikes: string[]; // ids d'ingrédients
  cuisines: Partial<Record<Cuisine, number>>; // 0 = jamais, 1 = normal, 2 = souvent
  equipment: Equipment[];
  /** Nombre visé de repas végétariens par semaine (sur 14). */
  vegPerWeek: number;
  /** Version des règles de planification appliquée au planning du foyer. */
  planVersion?: number;
  enseigne: string;
  planStart: string; // date ISO du premier jour planifié
  seed: number;
  notifs: NotifSettings;
  training: TrainingDay[];
  theme: 'auto' | 'clair' | 'sombre';
  updatedAt?: number;
}

export type Slot = 'dejeuner' | 'diner';

export interface PlanEntry {
  id: string; // `${date}_${slot}`
  date: string;
  slot: Slot;
  recipeId?: string;
  /** Repas libre (restaurant, invité, plat improvisé…). */
  free?: string;
  servings: number;
  locked?: boolean;
  /** Ingrédient(s) à sortir du congélateur la veille. */
  done?: boolean;
  updatedAt?: number;
}

export interface Rating {
  id: string; // recipeId
  stars?: number;
  fav?: boolean;
  disliked?: boolean;
  comment?: string;
  updatedAt?: number;
}

export type StockPlace = 'frigo' | 'congelateur' | 'placard';
export type DateKind = 'DLC' | 'DDM';

export interface StockItem {
  id: string;
  ingredientId?: string;
  name: string;
  qty: number;
  unit: Unit;
  place: StockPlace;
  bought?: string;
  /** Date limite. DLC = « à consommer jusqu'au », DDM = « de préférence avant ». */
  limit?: string;
  limitKind?: DateKind;
  leftover?: boolean;
  recipeId?: string;
  updatedAt?: number;
}

export interface ShopCheck {
  id: string; // `${week}|${key}`
  checked?: boolean;
  removed?: boolean;
  updatedAt?: number;
}

export interface ShopManual {
  id: string;
  week: string;
  name: string;
  qty?: string;
  rayon: Rayon;
  checked?: boolean;
  updatedAt?: number;
}

export interface PriceEntry {
  id: string; // `${ingredientId}|${enseigne}`
  ingredientId: string;
  enseigne: string;
  price: number; // même unité que Ingredient.price
  date: string;
  updatedAt?: number;
}

export interface Expense {
  id: string;
  date: string;
  amount: number;
  enseigne: string;
  note?: string;
  updatedAt?: number;
}

export interface Workout {
  id: string;
  date: string;
  type: string;
  minutes: number;
  long: boolean;
  updatedAt?: number;
}

export interface Photo {
  id: string; // recipeId
  data: string; // image JPEG compressée (data URL)
  updatedAt?: number;
}

/** Notification planifiée (envoyée par le serveur si les notifications push sont activées). */
export interface ScheduledNotif {
  id: string;
  at: string; // ISO
  title: string;
  body: string;
  kind: 'prep' | 'shopping' | 'thaw' | 'expiry' | 'planning';
  updatedAt?: number;
}

export interface Collections {
  settings: HouseholdSettings;
  persons: Person;
  plan: PlanEntry;
  recipes: Recipe;
  ingredients: Ingredient;
  ratings: Rating;
  stock: StockItem;
  shopChecks: ShopCheck;
  shopManual: ShopManual;
  prices: PriceEntry;
  expenses: Expense;
  workouts: Workout;
  photos: Photo;
  notifs: ScheduledNotif;
}

export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = [
  'settings', 'persons', 'plan', 'recipes', 'ingredients', 'ratings', 'stock',
  'shopChecks', 'shopManual', 'prices', 'expenses', 'workouts', 'photos', 'notifs',
];

export const ENSEIGNES = ['E.Leclerc', 'Lidl', 'Carrefour', 'Grand Frais', 'Boulangerie'];

export const DEFAULT_SETTINGS: HouseholdSettings = {
  id: 'foyer',
  onboarded: false,
  householdName: 'Notre foyer',
  servings: 2,
  budgetMin: 80,
  budgetMax: 100,
  diet: 'omnivore',
  allergies: [],
  intolerances: [],
  likes: [],
  dislikes: [],
  cuisines: {},
  equipment: ['plaques', 'four', 'micro-ondes', 'mixeur'],
  vegPerWeek: 2,
  enseigne: 'E.Leclerc',
  planStart: '',
  seed: 1,
  notifs: {
    enabled: true,
    prep: true,
    prepLunch: '11:30',
    prepDinner: '18:30',
    shopping: true,
    shoppingDay: 6,
    shoppingTime: '09:30',
    thaw: true,
    expiry: true,
    planning: true,
    planningDay: 0,
    planningTime: '18:00',
  },
  training: [],
  theme: 'auto',
};
