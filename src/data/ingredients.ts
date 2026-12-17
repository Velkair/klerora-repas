// Base d'ingrédients de Klerora - Repas.
//
// Valeurs nutritionnelles : pour 100 g, d'après les valeurs moyennes de la table
// Ciqual (ANSES) arrondies. Ce sont des ESTIMATIONS : la composition réelle dépend
// des produits achetés (marque, variété, cuisson).
//
// Prix : estimations de prix moyens en grande distribution en France (fin 2026),
// pas des prix relevés en magasin. Ils sont affichés comme « estimés » et chaque
// foyer peut saisir les prix réellement payés, par enseigne.
import type { Allergen, Ingredient, Kind, Rayon, Unit } from './types';

export const NUTRITION_SOURCE = 'Table Ciqual (ANSES), valeurs moyennes arrondies';
export const PRICE_SOURCE = 'Estimation de prix moyens en grande distribution (fin 2026)';

type Opts = {
  g?: number; // poids d'une pièce
  d?: number; // densité
  al?: Allergen[];
  k?: Kind;
  m?: number[];
  p?: boolean; // placard
  eq?: string;
  e?: string; // enseigne de référence
};

/** Mois de saison, de `from` à `to` inclus (passe l'hiver si besoin). */
function months(from: number, to: number): number[] {
  const out: number[] = [];
  let m = from;
  for (let i = 0; i < 12; i++) {
    out.push(m);
    if (m === to) break;
    m = (m % 12) + 1;
  }
  return out;
}

const FL: Rayon = 'fruits-legumes';
const VI: Rayon = 'viandes';
const PO: Rayon = 'poissons';
const LA: Rayon = 'laitiers';
const EP: Rayon = 'epicerie';
const FE: Rayon = 'feculents';
const SG: Rayon = 'surgeles';
const BO: Rayon = 'boulangerie';
const BS: Rayon = 'boissons';

function I(id: string, name: string, unit: Unit, rayon: Rayon, price: number, nutri: Ingredient['nutri'], o: Opts = {}): Ingredient {
  const enseigne = o.e ?? (rayon === BO ? 'Boulangerie' : rayon === FL ? 'Grand Frais' : 'E.Leclerc');
  return {
    id, name, unit, rayon, price, nutri, enseigne,
    gPerUnit: o.g, density: o.d, allergens: o.al, kind: o.k ?? (o.al?.includes('lait') ? 'laitier' : 'vegetal'),
    months: o.m, pantry: o.p, equivalent: o.eq,
  };
}

export const BASE_INGREDIENTS: Ingredient[] = [
  // ---------- Fruits et légumes ----------
  I('oignon', 'Oignon', 'pc', FL, 0.25, [40, 1.2, 7.5, 0.2, 1.7], { g: 110 }),
  I('oignon-rouge', 'Oignon rouge', 'pc', FL, 0.35, [40, 1.2, 7.5, 0.2, 1.7], { g: 120, eq: 'oignon' }),
  I('echalote', 'Échalote', 'pc', FL, 0.2, [72, 2.5, 14, 0.1, 3], { g: 30, eq: 'oignon' }),
  I('ail', 'Ail (gousse)', 'pc', FL, 0.06, [130, 6, 24, 0.5, 4.5], { g: 5 }),
  I('carotte', 'Carotte', 'pc', FL, 0.18, [36, 0.8, 6.6, 0.3, 2.7], { g: 120 }),
  I('pomme-de-terre', 'Pomme de terre', 'g', FL, 1.6, [80, 2, 17, 0.1, 2]),
  I('patate-douce', 'Patate douce', 'g', FL, 3, [86, 1.6, 17, 0.1, 3], { m: months(9, 3), eq: 'butternut' }),
  I('courgette', 'Courgette', 'pc', FL, 0.8, [16, 1.2, 1.8, 0.3, 1], { g: 250, m: months(5, 10) }),
  I('aubergine', 'Aubergine', 'pc', FL, 1, [20, 1, 3, 0.2, 2.5], { g: 300, m: months(6, 10) }),
  I('poivron', 'Poivron', 'pc', FL, 0.9, [27, 1, 4.6, 0.3, 1.8], { g: 180, m: months(6, 10) }),
  I('tomate', 'Tomate', 'pc', FL, 0.45, [19, 0.9, 2.8, 0.3, 1.2], { g: 120, m: months(6, 9), eq: 'tomates-concassees' }),
  I('tomate-cerise', 'Tomates cerises', 'g', FL, 6, [24, 1, 3.5, 0.3, 1.5], { m: months(5, 10) }),
  I('concombre', 'Concombre', 'pc', FL, 0.9, [13, 0.6, 1.8, 0.1, 0.6], { g: 350, m: months(5, 9) }),
  I('salade', 'Salade (laitue)', 'pc', FL, 1, [15, 1.3, 1.6, 0.3, 1.5], { g: 350, m: months(4, 10), eq: 'mache' }),
  I('mache', 'Mâche', 'g', FL, 12, [22, 2, 1.8, 0.4, 2], { m: months(10, 3) }),
  I('endive', 'Endive', 'pc', FL, 0.35, [17, 1, 2, 0.1, 1.6], { g: 120, m: months(10, 4) }),
  I('epinards', 'Épinards frais', 'g', FL, 6, [25, 2.9, 1.4, 0.4, 2.2], { m: [3, 4, 5, 9, 10, 11], eq: 'epinards-surgeles' }),
  I('brocoli', 'Brocoli', 'pc', FL, 1.6, [34, 3, 3, 0.4, 2.6], { g: 450, m: months(6, 11) }),
  I('chou-fleur', 'Chou-fleur', 'pc', FL, 2.2, [24, 2, 2.6, 0.3, 2.2], { g: 900, m: months(9, 4) }),
  I('chou', 'Chou vert', 'pc', FL, 2, [28, 1.6, 3.8, 0.2, 2.5], { g: 1000, m: months(10, 3) }),
  I('poireau', 'Poireau', 'pc', FL, 0.6, [27, 1.5, 4, 0.3, 2.5], { g: 200, m: months(9, 4) }),
  I('champignons', 'Champignons de Paris', 'g', FL, 5, [22, 3, 0.5, 0.3, 1.5]),
  I('haricots-verts', 'Haricots verts frais', 'g', FL, 4.5, [30, 2, 4.5, 0.2, 3], { m: months(6, 9), eq: 'haricots-verts-surgeles' }),
  I('butternut', 'Courge butternut', 'pc', FL, 2.4, [40, 1, 8.5, 0.1, 2], { g: 1200, m: months(9, 2) }),
  I('celeri', 'Céleri branche', 'pc', FL, 0.25, [16, 0.7, 2, 0.2, 1.6], { g: 40, al: ['celeri'] }),
  I('fenouil', 'Fenouil', 'pc', FL, 1.2, [20, 1.2, 2.9, 0.2, 2.3], { g: 300, m: months(6, 11) }),
  I('asperges', 'Asperges vertes', 'g', FL, 12, [25, 2.6, 2, 0.2, 2], { m: months(4, 6) }),
  I('betterave', 'Betterave cuite', 'pc', FL, 1.2, [45, 1.6, 8, 0.1, 2.5], { g: 250 }),
  I('avocat', 'Avocat', 'pc', FL, 1.2, [160, 2, 1, 15, 6], { g: 200 }),
  I('pousses-soja', 'Pousses de haricot mungo', 'g', FL, 6, [30, 3, 4, 0.2, 1.8]),
  I('citron', 'Citron', 'pc', FL, 0.45, [30, 0.8, 3, 0.3, 1], { g: 120 }),
  I('citron-vert', 'Citron vert', 'pc', FL, 0.4, [30, 0.7, 3, 0.2, 1], { g: 70, eq: 'citron' }),
  I('pomme', 'Pomme', 'pc', FL, 0.4, [53, 0.3, 11.6, 0.2, 1.4], { g: 160, m: months(8, 4) }),
  I('banane', 'Banane', 'pc', FL, 0.25, [90, 1.1, 20, 0.3, 2], { g: 120 }),
  I('orange', 'Orange', 'pc', FL, 0.4, [46, 0.9, 9, 0.2, 2], { g: 200, m: months(11, 4) }),
  I('gingembre', 'Gingembre frais', 'g', FL, 8, [80, 1.8, 15, 0.8, 2]),
  I('coriandre', 'Coriandre (botte)', 'pc', FL, 0.99, [25, 2, 1, 0.5, 3], { g: 30, eq: 'persil' }),
  I('persil', 'Persil plat (botte)', 'pc', FL, 0.99, [43, 3, 4, 0.8, 4], { g: 30 }),
  I('basilic', 'Basilic (botte)', 'pc', FL, 1.5, [30, 3, 1, 0.6, 3.5], { g: 20 }),
  I('menthe', 'Menthe (botte)', 'pc', FL, 1.3, [45, 3.5, 5, 0.7, 7], { g: 20 }),
  I('ciboulette', 'Ciboulette (botte)', 'pc', FL, 1.2, [30, 3, 2, 0.7, 2.5], { g: 20 }),

  // ---------- Viandes ----------
  I('poulet-filet', 'Filet de poulet', 'g', VI, 12, [121, 26, 0, 1.9, 0], { k: 'volaille', eq: 'dinde' }),
  I('poulet-cuisse', 'Cuisse de poulet', 'g', VI, 6.5, [180, 18, 0, 12, 0], { k: 'volaille' }),
  I('dinde', 'Escalope de dinde', 'g', VI, 11, [110, 24, 0, 1.5, 0], { k: 'volaille', eq: 'poulet-filet' }),
  I('boeuf-hache-5', 'Bœuf haché 5 %', 'g', VI, 11, [125, 21, 0, 5, 0], { k: 'boeuf' }),
  I('boeuf-hache-15', 'Bœuf haché 15 %', 'g', VI, 9.5, [210, 19, 0, 15, 0], { k: 'boeuf' }),
  I('boeuf-paleron', 'Bœuf à braiser (paleron)', 'g', VI, 14, [140, 21, 0, 6, 0], { k: 'boeuf' }),
  I('boeuf-rumsteck', 'Rumsteck de bœuf', 'g', VI, 22, [125, 23, 0, 3.5, 0], { k: 'boeuf', eq: 'boeuf-paleron' }),
  I('porc-filet', 'Filet mignon de porc', 'g', VI, 14, [120, 22, 0, 3.5, 0], { k: 'porc' }),
  I('lardons', 'Lardons', 'g', VI, 11, [235, 16, 0, 19, 0], { k: 'porc' }),
  I('jambon', 'Jambon blanc', 'g', VI, 13, [110, 20, 0.8, 3, 0], { k: 'porc' }),
  I('saucisse', 'Saucisse de Toulouse', 'g', VI, 9, [270, 15, 1, 23, 0], { k: 'porc' }),
  I('agneau', "Épaule d'agneau", 'g', VI, 18, [230, 18, 0, 17, 0], { k: 'agneau' }),

  // ---------- Poissons ----------
  I('saumon', 'Pavé de saumon', 'g', PO, 24, [200, 20, 0, 13, 0], { al: ['poisson'], k: 'poisson' }),
  I('cabillaud', 'Dos de cabillaud', 'g', PO, 22, [80, 18, 0, 0.7, 0], { al: ['poisson'], k: 'poisson', eq: 'colin' }),
  I('colin', 'Filet de colin (surgelé)', 'g', SG, 9, [80, 18, 0, 0.8, 0], { al: ['poisson'], k: 'poisson' }),
  I('thon', 'Thon au naturel (boîte)', 'g', EP, 18, [116, 26, 0, 1, 0], { al: ['poisson'], k: 'poisson' }),
  I('crevettes', 'Crevettes décortiquées cuites', 'g', PO, 20, [95, 21, 0, 1, 0], { al: ['crustaces'], k: 'fruits-de-mer' }),
  I('moules', 'Moules de bouchot (avec coquilles)', 'g', PO, 6, [30, 4.5, 1.2, 0.8, 0], { al: ['mollusques'], k: 'fruits-de-mer', m: months(7, 1) }),
  I('sardines', "Sardines à l'huile (boîte)", 'g', EP, 14, [210, 24, 0, 12, 0], { al: ['poisson'], k: 'poisson' }),

  // ---------- Produits laitiers et frais ----------
  I('oeuf', 'Œuf', 'pc', LA, 0.3, [140, 12.5, 0.5, 9.5, 0], { g: 60, al: ['oeufs'], k: 'oeuf' }),
  I('lait', 'Lait demi-écrémé', 'ml', LA, 1, [46, 3.2, 4.8, 1.6, 0], { al: ['lait'], d: 1.03 }),
  I('beurre', 'Beurre', 'g', LA, 10, [745, 0.7, 0.5, 82, 0], { al: ['lait'], p: true }),
  I('creme', 'Crème fraîche légère 15 %', 'g', LA, 5, [160, 2.7, 3.5, 15, 0], { al: ['lait'] }),
  I('yaourt', 'Yaourt nature', 'pc', LA, 0.2, [60, 4, 5, 3, 0], { g: 125, al: ['lait'] }),
  I('fromage-blanc', 'Fromage blanc 3 %', 'g', LA, 3, [75, 7.5, 4, 3, 0], { al: ['lait'], eq: 'yaourt' }),
  I('skyr', 'Skyr nature', 'g', LA, 4.5, [60, 10.5, 4, 0.2, 0], { al: ['lait'] }),
  I('mozzarella', 'Mozzarella (boule)', 'pc', LA, 1, [250, 18, 1.5, 19, 0], { g: 125, al: ['lait'] }),
  I('parmesan', 'Parmesan', 'g', LA, 22, [400, 33, 0, 29, 0], { al: ['lait'], eq: 'emmental' }),
  I('emmental', 'Emmental râpé', 'g', LA, 9, [370, 28, 0, 29, 0], { al: ['lait'] }),
  I('feta', 'Feta', 'g', LA, 12, [270, 15, 1, 23, 0], { al: ['lait'] }),
  I('chevre', 'Bûche de chèvre', 'g', LA, 14, [300, 18, 1, 25, 0], { al: ['lait'] }),
  I('reblochon', 'Reblochon', 'pc', LA, 6.5, [330, 20, 0, 28, 0], { g: 450, al: ['lait'] }),
  I('ricotta', 'Ricotta', 'g', LA, 9, [150, 9, 3, 11, 0], { al: ['lait'] }),
  I('tofu', 'Tofu ferme', 'g', LA, 9, [145, 15, 1.5, 9, 1], { al: ['soja'] }),
  I('pate-brisee', 'Pâte brisée (rouleau)', 'pc', LA, 1.2, [420, 6, 45, 24, 2], { g: 230, al: ['gluten', 'lait'] }),
  I('pate-feuilletee', 'Pâte feuilletée (rouleau)', 'pc', LA, 1.2, [400, 6, 38, 25, 2], { g: 230, al: ['gluten', 'lait'] }),
  I('pate-pizza', 'Pâte à pizza (rouleau)', 'pc', LA, 1.3, [270, 8, 48, 5, 2.5], { g: 260, al: ['gluten'] }),

  // ---------- Épicerie ----------
  I('huile-olive', "Huile d'olive", 'ml', EP, 9, [900, 0, 0, 100, 0], { d: 0.92, p: true }),
  I('huile', 'Huile de colza', 'ml', EP, 3, [900, 0, 0, 100, 0], { d: 0.92, p: true }),
  I('huile-sesame', 'Huile de sésame', 'ml', EP, 18, [900, 0, 0, 100, 0], { d: 0.92, al: ['sesame'], p: true }),
  I('sel', 'Sel', 'g', EP, 1, [0, 0, 0, 0, 0], { p: true }),
  I('poivre', 'Poivre moulu', 'g', EP, 30, [255, 10, 38, 3, 25], { p: true }),
  I('herbes-provence', 'Herbes de Provence', 'g', EP, 25, [260, 10, 30, 7, 35], { p: true }),
  I('curry', 'Curry en poudre', 'g', EP, 25, [325, 13, 26, 14, 33], { p: true }),
  I('cumin', 'Cumin moulu', 'g', EP, 30, [375, 18, 34, 22, 10], { p: true }),
  I('paprika', 'Paprika', 'g', EP, 25, [280, 14, 20, 13, 35], { p: true }),
  I('curcuma', 'Curcuma', 'g', EP, 25, [310, 10, 44, 3, 21], { p: true }),
  I('garam-masala', 'Garam masala', 'g', EP, 35, [380, 15, 45, 15, 25], { p: true }),
  I('ras-el-hanout', 'Ras-el-hanout', 'g', EP, 35, [350, 12, 40, 12, 25], { p: true }),
  I('cannelle', 'Cannelle', 'g', EP, 30, [250, 4, 55, 1.2, 53], { p: true }),
  I('piment', 'Piment en flocons', 'g', EP, 35, [320, 12, 30, 17, 27], { p: true }),
  I('bouillon', 'Bouillon (cube)', 'pc', EP, 0.12, [240, 10, 20, 13, 0], { g: 10, al: ['celeri'], p: true }),
  I('sauce-soja', 'Sauce soja', 'ml', EP, 6, [60, 8, 6, 0.5, 0.5], { al: ['gluten', 'soja'], d: 1.1, p: true }),
  I('vinaigre', 'Vinaigre de vin', 'ml', EP, 2, [20, 0, 0.5, 0, 0], { al: ['sulfites'], p: true }),
  I('vinaigre-riz', 'Vinaigre de riz', 'ml', EP, 6, [20, 0, 1, 0, 0], { p: true }),
  I('moutarde', 'Moutarde', 'g', EP, 4, [140, 7, 4, 10, 3], { al: ['moutarde'], p: true }),
  I('farine', 'Farine de blé', 'g', EP, 1, [345, 10, 72, 1, 3], { al: ['gluten'], p: true }),
  I('farine-sarrasin', 'Farine de sarrasin', 'g', EP, 4, [340, 12, 70, 3, 7]),
  I('maizena', 'Fécule de maïs', 'g', EP, 4, [350, 0.3, 87, 0, 1], { p: true }),
  I('chapelure', 'Chapelure', 'g', EP, 4, [380, 12, 72, 4, 4], { al: ['gluten'] }),
  I('sucre', 'Sucre', 'g', EP, 1.2, [400, 0, 100, 0, 0], { p: true }),
  I('miel', 'Miel', 'g', EP, 10, [320, 0.4, 80, 0, 0], { k: 'miel' }),
  I('concentre', 'Concentré de tomate', 'g', EP, 4, [85, 4.5, 13, 0.5, 4]),
  I('tomates-concassees', 'Tomates concassées (boîte)', 'g', EP, 2, [22, 1.2, 3, 0.2, 1.2]),
  I('lait-coco', 'Lait de coco', 'g', EP, 4.5, [170, 1.6, 2.5, 17, 0]),
  I('pois-chiches', 'Pois chiches (boîte, égouttés)', 'g', EP, 3.5, [120, 7, 14, 2.5, 5]),
  I('haricots-rouges', 'Haricots rouges (boîte, égouttés)', 'g', EP, 3, [110, 8, 14, 0.5, 7]),
  I('haricots-blancs', 'Haricots blancs (boîte, égouttés)', 'g', EP, 3, [100, 7, 13, 0.5, 6]),
  I('lentilles-corail', 'Lentilles corail', 'g', EP, 3.5, [340, 24, 50, 1.5, 11]),
  I('lentilles-vertes', 'Lentilles vertes', 'g', EP, 3, [320, 24, 45, 1.5, 17]),
  I('mais', 'Maïs doux (boîte, égoutté)', 'g', EP, 5, [90, 2.8, 16, 1.5, 3]),
  I('olives', 'Olives noires', 'g', EP, 12, [180, 1.5, 3, 18, 3]),
  I('pesto', 'Pesto au basilic', 'g', EP, 14, [450, 5, 6, 45, 2], { al: ['lait', 'fruits-a-coque'] }),
  I('tahini', 'Purée de sésame (tahini)', 'g', EP, 14, [600, 18, 21, 54, 9], { al: ['sesame'] }),
  I('graines-sesame', 'Graines de sésame', 'g', EP, 12, [580, 18, 12, 50, 12], { al: ['sesame'], p: true }),
  I('cacahuetes', 'Cacahuètes non salées', 'g', EP, 8, [600, 25, 15, 50, 8], { al: ['arachides'] }),
  I('beurre-cacahuete', 'Beurre de cacahuète', 'g', EP, 10, [600, 25, 15, 50, 6], { al: ['arachides'] }),
  I('noix-cajou', 'Noix de cajou', 'g', EP, 22, [580, 18, 27, 46, 3], { al: ['fruits-a-coque'] }),
  I('amandes', 'Amandes', 'g', EP, 15, [600, 21, 9, 52, 12], { al: ['fruits-a-coque'] }),
  I('noix', 'Cerneaux de noix', 'g', EP, 18, [700, 15, 7, 65, 6], { al: ['fruits-a-coque'] }),
  I('pruneaux', 'Pruneaux', 'g', EP, 10, [240, 2.5, 57, 0.5, 7]),
  I('flocons-avoine', "Flocons d'avoine", 'g', EP, 2.2, [370, 13, 58, 7, 10], { al: ['gluten'] }),
  I('chocolat-noir', 'Chocolat noir 70 %', 'g', EP, 12, [550, 8, 30, 42, 10], { al: ['lait', 'soja'] }),
  I('tortillas', 'Tortillas de blé', 'pc', EP, 0.2, [310, 8.5, 52, 7, 3], { g: 40, al: ['gluten'] }),
  I('pate-curry', 'Pâte de curry rouge', 'g', EP, 20, [130, 2, 10, 8, 5], { al: ['crustaces'] }),

  // ---------- Féculents ----------
  I('pates', 'Pâtes (penne, tagliatelles…)', 'g', FE, 1.8, [355, 12.5, 71, 1.5, 3], { al: ['gluten'] }),
  I('spaghetti', 'Spaghetti', 'g', FE, 1.8, [355, 12.5, 71, 1.5, 3], { al: ['gluten'], eq: 'pates' }),
  I('lasagnes', 'Feuilles de lasagnes', 'g', FE, 3, [355, 12.5, 71, 1.5, 3], { al: ['gluten'] }),
  I('gnocchi', 'Gnocchi', 'g', FE, 4, [150, 4, 32, 0.3, 2], { al: ['gluten'] }),
  I('riz-basmati', 'Riz basmati', 'g', FE, 3, [355, 8, 78, 0.6, 1.3]),
  I('riz-rond', 'Riz rond (risotto, sushi)', 'g', FE, 4.5, [350, 7, 79, 0.6, 1.5], { eq: 'riz-basmati' }),
  I('semoule', 'Semoule de blé', 'g', FE, 2.2, [360, 12, 73, 1.5, 3.5], { al: ['gluten'] }),
  I('quinoa', 'Quinoa', 'g', FE, 7, [370, 14, 64, 6, 7], { eq: 'boulgour' }),
  I('boulgour', 'Boulgour', 'g', FE, 3, [350, 12, 70, 1.5, 8], { al: ['gluten'] }),
  I('nouilles-riz', 'Nouilles / vermicelles de riz', 'g', FE, 5, [360, 6, 80, 0.6, 1.5]),
  I('nouilles-ble', 'Nouilles de blé (udon, ramen)', 'g', FE, 4, [350, 12, 70, 1.5, 3], { al: ['gluten'] }),

  // ---------- Surgelés ----------
  I('epinards-surgeles', 'Épinards hachés surgelés', 'g', SG, 3, [25, 2.9, 1, 0.4, 2.5]),
  I('haricots-verts-surgeles', 'Haricots verts surgelés', 'g', SG, 2.8, [30, 2, 4.5, 0.2, 3]),
  I('petits-pois', 'Petits pois surgelés', 'g', SG, 2.8, [70, 5.5, 9, 0.4, 5.5]),
  I('edamame', 'Edamame surgelés', 'g', SG, 8, [120, 11, 9, 5, 5], { al: ['soja'] }),
  I('fruits-rouges', 'Fruits rouges surgelés', 'g', SG, 8, [45, 1, 7, 0.3, 4]),

  // ---------- Boulangerie ----------
  I('baguette', 'Baguette', 'pc', BO, 1.1, [270, 9, 55, 1.5, 3], { g: 250, al: ['gluten'] }),
  I('pain-complet', 'Pain complet', 'pc', BO, 2.8, [245, 9, 44, 2.5, 7], { g: 400, al: ['gluten'] }),
  I('pain-burger', 'Pain à burger', 'pc', BO, 0.35, [280, 9, 50, 5, 2.5], { g: 60, al: ['gluten', 'lait', 'sesame'], e: 'E.Leclerc' }),
  I('pain-pita', 'Pain pita', 'pc', BO, 0.3, [270, 9, 55, 1.2, 2.5], { g: 70, al: ['gluten'], e: 'E.Leclerc' }),

  // ---------- Boissons (cuisine) ----------
  I('vin-rouge', 'Vin rouge (cuisine)', 'ml', BS, 6, [70, 0, 2.5, 0, 0], { al: ['sulfites'], k: 'alcool' }),
  I('vin-blanc', 'Vin blanc sec (cuisine)', 'ml', BS, 6, [70, 0, 2.5, 0, 0], { al: ['sulfites'], k: 'alcool' }),
];

/** Allergènes concernés par chaque intolérance (prudence : on exclut large). */
export const INTOLERANCE_ALLERGENS: Record<string, string[]> = {
  lactose: ['lait'],
  gluten: ['gluten'],
};
