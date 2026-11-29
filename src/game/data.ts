import type {
  BuildingDef,
  Category,
  GameState,
  ObjectiveDef,
  ResourceId,
  TechDef,
  TerrainDef,
  TerrainId,
} from './types';

export const RESOURCES: {
  id: ResourceId;
  label: string;
  short: string;
  color: string;
  icon: string;
}[] = [
  { id: 'metal', label: 'Ferrite', short: 'FE', color: '#8fe8ff', icon: 'metal' },
  { id: 'crystal', label: 'Cristal', short: 'CR', color: '#d54cff', icon: 'crystal' },
  { id: 'biomass', label: 'Biomasse', short: 'BIO', color: '#39ff9e', icon: 'biomass' },
  { id: 'water', label: 'Eau', short: 'H2O', color: '#00e5ff', icon: 'water' },
  { id: 'food', label: 'Nourriture', short: 'NUT', color: '#ffb03a', icon: 'food' },
  { id: 'research', label: 'Recherche', short: 'R&D', color: '#ff2a6d', icon: 'research' },
];

export const RESOURCE_MAP: Record<ResourceId, (typeof RESOURCES)[number]> = Object.fromEntries(
  RESOURCES.map((r) => [r.id, r]),
) as Record<ResourceId, (typeof RESOURCES)[number]>;

export const CAPS: Record<ResourceId, number> = {
  metal: 400,
  crystal: 300,
  biomass: 300,
  water: 300,
  food: 240,
  research: 9999,
};

export const MAX_LEVEL = 3;

export function levelOf(tile: { level?: number }): number {
  const raw = Math.floor(tile.level ?? 1);
  return Math.min(MAX_LEVEL, Math.max(1, raw));
}

/** Level 1 = 1.00, level 2 = 1.28, level 3 = 1.56. */
export function levelScale(level: number): number {
  return 1 + (levelOf({ level }) - 1) * 0.28;
}

export function upgradeCost(
  def: BuildingDef,
  level: number,
): Partial<Record<ResourceId, number>> {
  const factor = level <= 1 ? 0.7 : 1;
  const cost: Partial<Record<ResourceId, number>> = {};
  for (const [id, value] of Object.entries(def.cost) as [ResourceId, number][]) {
    cost[id] = Math.max(5, Math.ceil((value * factor) / 5) * 5);
  }
  return cost;
}

export function upgradeCostLabel(def: BuildingDef, level: number): string {
  const cost = upgradeCost(def, level);
  return Object.entries(cost)
    .map(([id, value]) => `${value} ${RESOURCE_MAP[id as ResourceId].label.toLowerCase()}`)
    .join(' · ');
}

export const TERRAIN: Record<TerrainId, TerrainDef> = {
  ash: {
    id: 'ash',
    name: 'Plaine de cendre',
    short: 'Cendre',
    color: '#241a38',
    edge: '#0a0514',
    glow: '#7b5cff',
    desc: "Une étendue de poussière basaltique. Stable, mais stérile : rien n'y pousse, rien n'y brille.",
  },
  xenoflore: {
    id: 'xenoflore',
    name: 'Xénoflore',
    short: 'Flore',
    resource: 'biomass',
    color: '#0d4938',
    edge: '#04120c',
    glow: '#39ff9e',
    desc: "Une jungle rampante de spores luminescentes. Sa biomasse nourrit les serres et alimente les bio-réacteurs.",
  },
  crystal: {
    id: 'crystal',
    name: 'Champ de cristal',
    short: 'Cristal',
    resource: 'crystal',
    color: '#3a1058',
    edge: '#12041f',
    glow: '#d54cff',
    desc: "Des échardes de xéno-cristal vibrent à une fréquence inconnue. Elles stockent l'énergie mieux que n'importe quel accumulateur humain.",
  },
  ice: {
    id: 'ice',
    name: 'Glacier de méthane',
    short: 'Glace',
    resource: 'water',
    color: '#0b3a56',
    edge: '#03111c',
    glow: '#00e5ff',
    desc: "Une calotte de glace ancienne, riche en eau et en composés volatils. Indispensable à toute forme de vie.",
  },
  iron: {
    id: 'iron',
    name: 'Dunes de ferrite',
    short: 'Ferrite',
    resource: 'metal',
    color: '#4a2c16',
    edge: '#160a04',
    glow: '#ffb03a',
    desc: "Du sable chargé de métaux lourds, magnétique et dense. Le squelette de votre colonie dormait ici.",
  },
  rift: {
    id: 'rift',
    name: 'Faille béante',
    short: 'Faille',
    color: '#120316',
    edge: '#050108',
    glow: '#ff2a6d',
    desc: "Une déchirure dans la croûte. Aucune structure ne peut y tenir. Une lueur rose en remonte, sans source.",
  },
  ruins: {
    id: 'ruins',
    name: 'Ruines xénos',
    short: 'Ruines',
    color: '#33203c',
    edge: '#120814',
    glow: '#f9f002',
    desc: "Des monolithes taillés par une main qui n'était pas humaine. Leur géométrie perturbe vos instruments — et fascine vos chercheurs.",
  },
};

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: 'extraction', label: 'Extraction' },
  { id: 'energie', label: 'Énergie' },
  { id: 'vie', label: 'Vie' },
  { id: 'science', label: 'Science' },
  { id: 'defense', label: 'Défense' },
  { id: 'protocole', label: 'Protocole' },
];

export const BUILDINGS: Record<string, BuildingDef> = {
  core: {
    id: 'core',
    name: 'Atterrisseur « Aurore »',
    category: 'protocole',
    desc: "Le cœur de la colonie. Il fournit l'énergie de base, la capacité d'accueil et recycle la ferraille en continu.",
    cost: {},
    power: 4,
    jobs: 0,
    popCap: 4,
    unique: true,
    buildable: false,
    upgradable: false,
    output: [
      { resource: 'metal', rate: 0.5 },
      { resource: 'crystal', rate: 0.15 },
    ],
  },
  solar_array: {
    id: 'solar_array',
    name: 'Voile solaire',
    category: 'energie',
    desc: "Une voile photovoltaïque déployée au sol. Puissance maximale au zénith, quasi nulle pendant la nuit.",
    cost: { metal: 25 },
    power: 6.5,
    jobs: 0,
  },
  relay: {
    id: 'relay',
    name: 'Relais de charge',
    category: 'energie',
    desc: "Aucun rendement, mais il conduit l'énergie pour presque rien. Chaque bâtiment conduit ; le relais le fait à bas coût.",
    cost: { metal: 12 },
    power: 0,
    jobs: 0,
    upgradable: false,
  },
  fusion_reactor: {
    id: 'fusion_reactor',
    name: 'Réacteur de fusion',
    category: 'energie',
    desc: "Un tore magnétique qui comprime du cristal jusqu'à la fusion froide. La solution à toute pénurie d'énergie.",
    cost: { metal: 95, crystal: 40 },
    power: 20,
    jobs: 2,
    requiresTech: 'fusion',
    input: { resource: 'crystal', rate: 0.7 },
  },
  biomass_extractor: {
    id: 'biomass_extractor',
    name: 'Bio-extracteur',
    category: 'extraction',
    desc: 'Aspire et compresse la matière organique de la xénoflore. À placer sur un secteur de flore.',
    cost: { metal: 30 },
    power: -1,
    jobs: 2,
    terrain: ['xenoflore'],
    output: [{ resource: 'biomass', rate: 2.1 }],
  },
  crystal_harvester: {
    id: 'crystal_harvester',
    name: 'Résonateur cristallin',
    category: 'extraction',
    desc: 'Accorde une lame de résonance sur la fréquence des cristaux et les détache sans les briser.',
    cost: { metal: 45 },
    power: -2,
    jobs: 2,
    terrain: ['crystal'],
    output: [{ resource: 'crystal', rate: 1.6 }],
  },
  iron_mine: {
    id: 'iron_mine',
    name: 'Mine de ferrite',
    category: 'extraction',
    desc: 'Un puits de forage magnétique qui trie le sable ferreux. À placer sur des dunes de ferrite.',
    cost: { metal: 40, crystal: 5 },
    power: -2,
    jobs: 2,
    terrain: ['iron'],
    output: [{ resource: 'metal', rate: 2.2 }],
  },
  cryo_pump: {
    id: 'cryo_pump',
    name: 'Pompe cryogénique',
    category: 'extraction',
    desc: 'Fait fondre la glace et remonte l’eau sous forme de vapeur condensée. À placer sur un glacier.',
    cost: { metal: 35 },
    power: -2,
    jobs: 1,
    terrain: ['ice'],
    output: [{ resource: 'water', rate: 2.2 }],
  },
  hydroponics: {
    id: 'hydroponics',
    name: 'Serre hydroponique',
    category: 'vie',
    desc: 'Cultive des protéines xéno-adaptées sous dôme pressurisé. Consomme de l’eau, nourrit la colonie.',
    cost: { metal: 42, biomass: 10 },
    power: -2,
    jobs: 2,
    output: [{ resource: 'food', rate: 3.2 }],
    input: { resource: 'water', rate: 1.4 },
  },
  habitat: {
    id: 'habitat',
    name: 'Habitat pressurisé',
    category: 'vie',
    desc: 'Un dôme de survie pour six colons. Sans habitat libre, la colonie cesse de croître.',
    cost: { metal: 55, biomass: 22 },
    power: -1,
    jobs: 0,
    popCap: 6,
  },
  infirmary: {
    id: 'infirmary',
    name: 'Bio-infirmerie',
    category: 'vie',
    desc: 'Soins, filtrage sanguin, soutien psychologique. Remonte le moral de toute la colonie.',
    cost: { metal: 45, biomass: 20 },
    power: -2,
    jobs: 1,
    morale: 6,
  },
  lab: {
    id: 'lab',
    name: 'Laboratoire xéno',
    category: 'science',
    desc: 'Analyse la biologie et la technologie du site. Produit de la recherche, la monnaie de toute percée.',
    cost: { metal: 50, crystal: 15 },
    power: -3,
    jobs: 3,
    output: [{ resource: 'research', rate: 2.2 }],
  },
  turret: {
    id: 'turret',
    name: 'Tourelle à impulsion',
    category: 'defense',
    desc: 'Un canon magnétique automatisé. Repousse la faune cristalline et rassure les colons.',
    cost: { metal: 50, crystal: 10 },
    power: -2,
    jobs: 1,
    defense: 6,
    requiresTech: 'defense',
  },
  wind_turbine: {
    id: 'wind_turbine',
    name: 'Éolienne ionique',
    category: 'energie',
    desc: "Une pale supraconductrice capte les vents chargés de la haute atmosphère. Produit de jour comme de nuit.",
    cost: { metal: 34, crystal: 4 },
    power: 4.2,
    jobs: 0,
  },
  geothermal_tap: {
    id: 'geothermal_tap',
    name: 'Forage géothermique',
    category: 'energie',
    desc: 'Descend jusqu’à la chambre magmatique et convertit la chaleur de la croûte en courant continu.',
    cost: { metal: 72, crystal: 18 },
    power: 11,
    jobs: 1,
    requiresTech: 'geothermal',
  },
  water_recycler: {
    id: 'water_recycler',
    name: 'Boucle de recyclage',
    category: 'vie',
    desc: 'Filtre les effluents du dôme et récupère l’eau grise. Fonctionne sans gisement, mais consomme du courant.',
    cost: { metal: 46, crystal: 8 },
    power: -1,
    jobs: 1,
    output: [{ resource: 'water', rate: 1.4 }],
  },
  atmo_condenser: {
    id: 'atmo_condenser',
    name: 'Condenseur atmosphérique',
    category: 'extraction',
    desc: 'Aspire l’humidité de l’air raréfié et la condense en eau potable. Aucun glacier requis.',
    cost: { metal: 58, crystal: 16 },
    power: -3,
    jobs: 1,
    output: [{ resource: 'water', rate: 2.6 }],
    requiresTech: 'atmo-harvest',
  },
  food_vats: {
    id: 'food_vats',
    name: 'Cuves protéiques',
    category: 'vie',
    desc: 'Fermente la biomasse en rations compactes. Bien plus dense qu’une serre, mais exigeante en énergie.',
    cost: { metal: 62, biomass: 26 },
    power: -3,
    jobs: 2,
    output: [{ resource: 'food', rate: 5.4 }],
    input: { resource: 'biomass', rate: 0.8 },
    requiresTech: 'bioreactor',
  },
  research_annex: {
    id: 'research_annex',
    name: 'Annexe quantique',
    category: 'science',
    desc: 'Un laboratoire secondaire bâti autour d’un cristal calculateur. Accélère toutes les percées.',
    cost: { metal: 68, crystal: 24 },
    power: -2,
    jobs: 2,
    output: [{ resource: 'research', rate: 3.0 }],
    requiresTech: 'quantum-lab',
  },
  shield_generator: {
    id: 'shield_generator',
    name: 'Générateur de bouclier',
    category: 'defense',
    desc: 'Un dôme d’interférence qui dévie les projectiles et décourage la faune cristalline.',
    cost: { metal: 84, crystal: 28 },
    power: -5,
    jobs: 1,
    defense: 13,
    requiresTech: 'shielding',
  },
  drone_hub: {
    id: 'drone_hub',
    name: 'Nid de drones',
    category: 'extraction',
    desc: 'Une flotte autonome qui racle les environs et rapporte ferrite et cristal sans gisement dédié.',
    cost: { metal: 78, crystal: 22 },
    power: -3,
    jobs: 1,
    output: [
      { resource: 'metal', rate: 1.4 },
      { resource: 'crystal', rate: 1.2 },
    ],
    requiresTech: 'drone-swarm',
  },
  archive_vault: {
    id: 'archive_vault',
    name: 'Coffre des mémoires',
    category: 'science',
    desc: 'Archive vivante des signaux xénos. Unique, elle nourrit la recherche et apaise les colons.',
    cost: { metal: 92, crystal: 40 },
    power: -4,
    jobs: 2,
    morale: 5,
    output: [{ resource: 'research', rate: 4.5 }],
    requiresTech: 'xeno-archive',
    unique: true,
  },
  orbital_drop: {
    id: 'orbital_drop',
    name: 'Largage orbital',
    category: 'protocole',
    desc: 'Un module de descente guidée qui récupère les conteneurs laissés en orbite. La doctrine orbital transforme le ciel en entrepôt.',
    cost: { metal: 70, crystal: 35 },
    power: -1,
    jobs: 0,
    output: [
      { resource: 'metal', rate: 1.6 },
      { resource: 'crystal', rate: 1.1 },
    ],
    requiresDoctrine: 'orbital',
    unique: true,
  },
  xeno_resonance: {
    id: 'xeno_resonance',
    name: 'Résonance xénos',
    category: 'science',
    desc: 'Un puits de résonance qui écoute la croûte et restitue ses motifs en recherche et en biomasse. La doctrine xeno fait de la planète un laboratoire.',
    cost: { metal: 65, crystal: 25, biomass: 40 },
    power: -2,
    jobs: 1,
    output: [
      { resource: 'research', rate: 2.2 },
      { resource: 'biomass', rate: 1.2 },
    ],
    requiresDoctrine: 'xeno',
    unique: true,
  },
  beacon: {
    id: 'beacon',
    name: 'Balise de saut',
    category: 'protocole',
    desc: "Un émetteur quantique capable de fendre le vide. Une fois alimentée six cycles, elle ouvrira la route vers la Terre.",
    cost: { metal: 120, crystal: 100, biomass: 60 },
    power: -12,
    jobs: 0,
    requiresTech: 'beacon',
    unique: true,
    upgradable: false,
  },
};

export const BUILDABLE = Object.values(BUILDINGS).filter((b) => b.buildable !== false);

export const TECHS: TechDef[] = [
  {
    id: 'xeno-bio',
    name: 'Symbiose xéno',
    branch: 'Xénobiologie',
    cost: 40,
    desc: 'Les cultures s’accordent à la flore locale. +40 % de biomasse extraite.',
  },
  {
    id: 'deep-drill',
    name: 'Forage profond',
    branch: 'Ingénierie',
    cost: 45,
    desc: 'Nouvelles têtes de forage. +40 % de ferrite et de cristal extraits.',
  },
  {
    id: 'thermal',
    name: 'Voiles photoniques',
    branch: 'Ingénierie',
    cost: 55,
    desc: 'Couches photochromiques. +60 % de puissance pour les voiles solaires.',
  },
  {
    id: 'defense',
    name: 'Grille défensive',
    branch: 'Ingénierie',
    cost: 60,
    desc: 'Débloque la tourelle à impulsion, seule réponse connue à la faune cristalline.',
  },
  {
    id: 'habitat-2',
    name: 'Habitats modulaires',
    branch: 'Ingénierie',
    cost: 70,
    desc: 'Modules empilables. +4 de capacité de population pour toute la colonie.',
  },
  {
    id: 'neural',
    name: 'Interface neurale',
    branch: 'Xénobiologie',
    cost: 95,
    requires: ['xeno-bio'],
    desc: 'Le langage des ruines devient lisible. +50 % de production scientifique.',
  },
  {
    id: 'fusion',
    name: 'Fusion à cristaux',
    branch: 'Ingénierie',
    cost: 120,
    requires: ['thermal'],
    desc: 'Débloque le réacteur de fusion, source d’énergie quasi illimitée.',
  },
  {
    id: 'water-loop',
    name: 'Boucle hydrique',
    branch: 'Ingénierie',
    cost: 50,
    desc: 'Récupération totale des eaux grises. +25 % de production d’eau.',
  },
  {
    id: 'atmo-harvest',
    name: 'Moisson atmosphérique',
    branch: 'Ingénierie',
    cost: 60,
    requires: ['water-loop'],
    desc: 'Débloque le condenseur atmosphérique, producteur d’eau sans gisement.',
  },
  {
    id: 'bioreactor',
    name: 'Bio-réacteurs',
    branch: 'Xénobiologie',
    cost: 80,
    requires: ['xeno-bio'],
    desc: 'Débloque les cuves protéiques et augmente de 25 % la nourriture produite.',
  },
  {
    id: 'geothermal',
    name: 'Forage géothermique',
    branch: 'Ingénierie',
    cost: 70,
    requires: ['thermal'],
    desc: 'Débloque le forage géothermique, une source d’énergie constante.',
  },
  {
    id: 'drone-swarm',
    name: 'Essaim autonome',
    branch: 'Ingénierie',
    cost: 85,
    requires: ['deep-drill'],
    desc: 'Débloque le nid de drones, qui extrait ferrite et cristal sans gisement.',
  },
  {
    id: 'shielding',
    name: 'Bouclier d’interférence',
    branch: 'Ingénierie',
    cost: 95,
    requires: ['defense'],
    desc: 'Débloque le générateur de bouclier et renforce la défense de 30 %.',
  },
  {
    id: 'quantum-lab',
    name: 'Calculateur quantique',
    branch: 'Xénologie',
    cost: 110,
    requires: ['neural'],
    desc: 'Débloque l’annexe quantique et augmente de 25 % la production scientifique.',
  },
  {
    id: 'xeno-archive',
    name: 'Archives xénos',
    branch: 'Xénologie',
    cost: 130,
    requires: ['quantum-lab'],
    desc: 'Débloque le coffre des mémoires, unique et très productif en recherche.',
  },
  {
    id: 'terraform',
    name: 'Terraformation douce',
    branch: 'Xénobiologie',
    cost: 150,
    requires: ['bioreactor', 'habitat-2'],
    desc: 'Adapte l’atmosphère aux colons : +4 de capacité et +3 de moral cible.',
  },
  {
    id: 'beacon',
    name: 'Balise de saut',
    branch: 'Xénologie',
    cost: 180,
    requires: ['fusion', 'neural'],
    desc: 'Débloque la balise de saut. La seule issue possible hors de Xylos-9.',
  },
];

export const TECH_MAP: Record<string, TechDef> = Object.fromEntries(TECHS.map((t) => [t.id, t]));

export function buildingsOf(s: GameState): { key: string; id: string }[] {
  return Object.values(s.tiles)
    .filter((t) => t.building)
    .map((t) => ({ key: t.key, id: t.building as string }));
}

export function countBuilding(s: GameState, id: string) {
  return buildingsOf(s).filter((b) => b.id === id).length;
}

export const OBJECTIVES: ObjectiveDef[] = [
  {
    id: 'bio',
    title: 'Extraire la biomasse',
    hint: 'Placez un bio-extracteur sur un secteur de xénoflore, relié au réseau.',
    reward: { metal: 25 },
    test: (s) => countBuilding(s, 'biomass_extractor') > 0,
  },
  {
    id: 'solar',
    title: 'Allumer le réseau',
    hint: 'Déployez une voile solaire ou une éolienne ionique.',
    reward: { metal: 18 },
    test: (s) => countBuilding(s, 'solar_array') > 0 || countBuilding(s, 'wind_turbine') > 0,
  },
  {
    id: 'relay',
    title: 'Étendre la grille',
    hint: 'Reliez un secteur éloigné avec un relais de charge.',
    reward: { crystal: 12 },
    test: (s) => countBuilding(s, 'relay') > 0,
  },
  {
    id: 'iron',
    title: 'Forger le métal',
    hint: 'Ouvrez une mine de ferrite.',
    reward: { biomass: 20 },
    test: (s) => countBuilding(s, 'iron_mine') > 0,
  },
  {
    id: 'water',
    title: 'Trouver l’eau',
    hint: 'Installez une pompe cryogénique sur un glacier.',
    reward: { crystal: 15 },
    test: (s) => countBuilding(s, 'cryo_pump') > 0,
  },
  {
    id: 'habitat',
    title: 'Accueillir la vie',
    hint: 'Construisez un habitat pressurisé.',
    reward: { biomass: 25 },
    test: (s) => countBuilding(s, 'habitat') > 0,
  },
  {
    id: 'infirmary',
    title: 'Prendre soin',
    hint: 'Ouvrez une bio-infirmerie.',
    reward: { water: 25 },
    test: (s) => countBuilding(s, 'infirmary') > 0,
  },
  {
    id: 'pop6',
    title: 'Six âmes',
    hint: 'Atteignez une population de 6 colons.',
    reward: { metal: 35 },
    test: (s) => s.population >= 6,
  },
  {
    id: 'lab',
    title: 'Comprendre Xylos',
    hint: 'Installez un laboratoire xéno.',
    reward: { crystal: 20 },
    test: (s) => countBuilding(s, 'lab') > 0,
  },
  {
    id: 'tech6',
    title: 'Six percées',
    hint: 'Achevez six recherches.',
    reward: { research: 40 },
    test: (s) => s.techs.length >= 6,
  },
  {
    id: 'pop10',
    title: 'Dix âmes',
    hint: 'Portez la colonie à 10 colons.',
    reward: { food: 30 },
    test: (s) => s.population >= 10,
  },
  {
    id: 'defense',
    title: 'Bouclier vivant',
    hint: 'Atteignez 20 points de défense.',
    reward: { metal: 45, crystal: 15 },
    test: (s) => s.defense >= 20,
  },
  {
    id: 'upgrade4',
    title: 'Moderniser la colonie',
    hint: 'Améliorez quatre bâtiments au niveau 2 ou plus.',
    reward: { research: 50 },
    test: (s) =>
      Object.values(s.tiles).filter((t) => t.building && levelOf(t) > 1).length >= 4,
  },
  {
    id: 'fusion',
    title: 'Domestiquer l’étoile',
    hint: 'Mettez un réacteur de fusion en service.',
    reward: { metal: 50 },
    test: (s) => countBuilding(s, 'fusion_reactor') > 0,
  },
  {
    id: 'geothermal',
    title: 'Dompter la croûte',
    hint: 'Forez une source géothermique.',
    reward: { crystal: 30 },
    test: (s) => countBuilding(s, 'geothermal_tap') > 0,
  },
  {
    id: 'archive',
    title: 'Mémoire de Xylos',
    hint: 'Érigez le coffre des mémoires xénos.',
    reward: { research: 80 },
    test: (s) => countBuilding(s, 'archive_vault') > 0,
  },
  {
    id: 'beacon',
    title: 'Le signal',
    hint: 'Érigez la balise de saut et maintenez-la sous tension six cycles.',
    test: (s) => countBuilding(s, 'beacon') > 0,
  },
];

export const CYCLES_PER_SOL = 12;
export const DAY_CYCLES = 8;

export const SPEEDS = [0, 3000, 1600, 780];

export function isDay(s: GameState) {
  return s.cycle < DAY_CYCLES;
}

export function fmt(n: number, digits = 1) {
  const rounded = Math.round(n * 10 ** digits) / 10 ** digits;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(digits);
}

export function signed(n: number, digits = 1) {
  if (Math.abs(n) < 0.005) return '±0';
  return `${n > 0 ? '+' : '−'}${fmt(Math.abs(n), digits)}`;
}
