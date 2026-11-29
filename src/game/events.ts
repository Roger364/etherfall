import type { Doctrine, GameState, LogKind, StoryChainId } from './types';

export interface EventChoice {
  label: string;
  hint: string;
  /** Flags written into the run; later chain beats read them. */
  flags?: string[];
  apply: (s: GameState) => { text: string; kind: LogKind };
}

export interface StoryChain {
  id: StoryChainId;
  stage: 1 | 2 | 3;
  doctrine?: Doctrine;
}

export interface GameEvent {
  id: string;
  title: string;
  text: string;
  icon: string;
  /** Scripted beats are never drawn by the random event pool. */
  once?: boolean;
  /** A three-beat story; stage 2/3 only appear after the previous flag. */
  chain?: StoryChain;
  choices: EventChoice[];
}

const pay = (s: GameState, res: 'metal' | 'crystal' | 'biomass' | 'water' | 'food', amount: number) => {
  const used = Math.min(s.resources[res], amount);
  s.resources[res] -= used;
  return used >= amount;
};

const has = (s: GameState, id: string) =>
  Object.values(s.tiles).some((t) => t.building === id && (s.eff[t.key] ?? 0) > 0.05);

const addMod = (
  s: GameState,
  id: string,
  label: string,
  cycles: number,
  effect: { solar?: number; research?: number; extract?: number },
) => {
  s.modifiers = [...s.modifiers.filter((m) => m.id !== id), { id, label, cycles, effect }];
};

export const EVENTS: GameEvent[] = [
  {
    id: 'first-contact',
    title: 'Le premier contact',
    icon: 'core',
    once: true,
    text: "Une vibration régulière traverse les fondations du cœur. ARIA la localise sous la plaine, à quelques mètres de la colonie. Ce n'est pas un séisme : quelque chose attend une réponse.",
    choices: [
      {
        label: 'Consolider le cœur',
        hint: '−20 ferrite · +10 eau · moral +8',
        apply: (s) => {
          if (s.resources.metal >= 20) {
            s.resources.metal -= 20;
            s.resources.water += 10;
            s.morale += 8;
            return {
              text: "Les vérins mordent la roche. Une poche d'eau de refroidissement affleure, et la colonie respire mieux.",
              kind: 'good',
            };
          }
          s.morale -= 4;
          return {
            text: 'Le ferrite manque. Les fondations tremblent toute la nuit ; le moral encaisse le choc.',
            kind: 'bad',
          };
        },
      },
      {
        label: 'Répondre à l’écho',
        hint: '+35 R&D · solaire −20 % pendant 5 cycles',
        apply: (s) => {
          s.resources.research += 35;
          addMod(s, 'first-contact', 'Écho sous la cendre', 5, { solar: 0.8 });
          return {
            text: 'L’écho se déplie dans les instruments. Trente-cinq ans de données xénos, en une seule nuit.',
            kind: 'info',
          };
        },
      },
    ],
  },
  {
    id: 'dust',
    title: 'Tempête de sable ionisé',
    icon: 'power',
    text: "Un mur de poussière magnétique approche par l'ouest. Les voiles solaires vont encaisser la charge. Vous avez quelques minutes pour réagir.",
    choices: [
      {
        label: 'Replier les voiles',
        hint: 'Coûte 24 ferrite · aucun malus',
        apply: (s) => {
          const ok = pay(s, 'metal', 24);
          if (ok) {
            s.morale += 3;
            return { text: 'Les voiles ont été repliées à temps. Le réseau tient bon.', kind: 'good' };
          }
          addMod(s, 'dust', 'Tempête ionisée', 8, { solar: 0.55 });
          return { text: "Ferrite insuffisant : les voiles ont été soufflées. Solaire réduit de 45 %.", kind: 'bad' };
        },
      },
      {
        label: 'Laisser passer la tempête',
        hint: 'Solaire −45 % pendant 8 cycles',
        apply: (s) => {
          addMod(s, 'dust', 'Tempête ionisée', 8, { solar: 0.55 });
          s.morale -= 4;
          return { text: 'La tempête racle la plaine. Les voiles encaissent, le moral aussi.', kind: 'bad' };
        },
      },
    ],
  },
  {
    id: 'fauna',
    title: 'Faune cristalline',
    icon: 'defense',
    chain: { id: 'crew', stage: 3 },
    text: "Des silhouettes de verre se déplacent au bord du réseau. Elles ne respirent pas, ne chassent pas — elles étudient vos structures. L'une d'elles accélère.",
    choices: [
      {
        label: 'Déployer les tourelles',
        hint: 'Défense ≥ 5 : repoussée',
        flags: ['chain-crew-3'],
        apply: (s) => {
          if (s.defense >= 5) {
            s.resources.biomass += 18;
            s.morale += 5;
            return { text: 'Les tourelles dispersent le troupeau. Les éclats récupérés enrichissent vos réserves de biomasse.', kind: 'good' };
          }
          s.population = Math.max(0, s.population - 1);
          s.morale -= 8;
          return { text: 'Sans défense, la créature a traversé le dôme. Un colon est porté disparu.', kind: 'bad' };
        },
      },
      {
        label: 'Se retrancher et éteindre',
        hint: '−25 nourriture · moral −6',
        flags: ['chain-crew-3'],
        apply: (s) => {
          pay(s, 'food', 25);
          s.morale -= 6;
          return { text: 'La colonie s’éteint et retient son souffle. Au matin, les silhouettes ont disparu.', kind: 'info' };
        },
      },
    ],
  },
  {
    id: 'sample',
    title: 'Échantillon vivant',
    icon: 'biomass',
    text: "La sonde a ramené une masse organique qui pulse encore. Elle émet un signal régulier, comme un battement de cœur ralenti. Vos chercheurs demandent la permission.",
    choices: [
      {
        label: 'Étudier en quarantaine',
        hint: '+50 recherche · moral −4',
        apply: (s) => {
          s.resources.research += 50;
          s.morale -= 4;
          return { text: 'L’échantillon livre des séquences impossibles. Deux chercheurs ne dorment plus.', kind: 'good' };
        },
      },
      {
        label: 'Sceller la capsule',
        hint: '+18 biomasse · moral +4',
        apply: (s) => {
          s.resources.biomass += 18;
          s.morale += 4;
          return { text: 'La capsule est scellée dans le basalte. Les colons dorment mieux.', kind: 'good' };
        },
      },
    ],
  },
  {
    id: 'echo',
    title: 'Écho du signal',
    icon: 'beacon',
    chain: { id: 'memory', stage: 1, doctrine: 'xeno' },
    text: "Pour la troisième fois cette semaine, la même signature traverse les antennes. Ce n'est pas un hasard : quelque chose, sous la croûte, répète votre nom.",
    choices: [
      {
        label: 'Tracer la source',
        hint: '+75 recherche',
        flags: ['chain-memory-1'],
        apply: (s) => {
          s.resources.research += 75;
          return { text: 'Le signal remonte vers une chambre à trois kilomètres sous les ruines. Le laboratoire exulte.', kind: 'good' };
        },
      },
      {
        label: 'Couper la réception',
        hint: 'Moral +8',
        flags: ['chain-memory-1'],
        apply: (s) => {
          s.morale += 8;
          return { text: 'Le silence revient sur les ondes. La colonie respire.', kind: 'good' };
        },
      },
    ],
  },
  {
    id: 'geyser',
    title: 'Geyser de méthane',
    icon: 'water',
    text: "Le sol s'est ouvert sous le glacier. Un geyser de vapeur et de méthane monte à trente mètres, chargé de cristaux arrachés aux profondeurs.",
    choices: [
      {
        label: 'Capter la vapeur',
        hint: '+50 eau',
        apply: (s) => {
          s.resources.water += 50;
          return { text: 'Les condensateurs se remplissent en quelques heures. De l’eau pour des semaines.', kind: 'good' };
        },
      },
      {
        label: 'Forer la poche',
        hint: '+38 cristal · moral −6',
        apply: (s) => {
          s.resources.crystal += 38;
          s.morale -= 6;
          return { text: 'Le forage libère un geyser de cristaux — et une odeur qui rend les colons malades.', kind: 'bad' };
        },
      },
    ],
  },
  {
    id: 'plague',
    title: 'Fièvre xéno',
    icon: 'infirmary',
    chain: { id: 'crew', stage: 1 },
    text: "Trois colons présentent les mêmes symptômes : phosphorescence sous la peau, insomnie, souvenirs qui ne leur appartiennent pas. La fièvre se propage.",
    choices: [
      {
        label: 'Protocole médical complet',
        hint: 'Infirmerie : aucun mort',
        flags: ['chain-crew-1'],
        apply: (s) => {
          if (has(s, 'infirmary')) {
            s.resources.research += 25;
            s.morale -= 2;
            return { text: "L'infirmerie isole la souche et stabilise les malades. La fièvre recule.", kind: 'good' };
          }
          s.population = Math.max(0, s.population - 1);
          s.morale -= 12;
          return { text: 'Sans infirmerie, la fièvre emporte un colon. Les autres brûlent de fièvre.', kind: 'bad' };
        },
      },
      {
        label: 'Brûler les cultures',
        hint: '−30 biomasse · −20 eau · aucun mort',
        flags: ['chain-crew-1'],
        apply: (s) => {
          pay(s, 'biomass', 30);
          pay(s, 'water', 20);
          s.morale -= 4;
          return { text: 'Les serres sont stérilisées au plasma. Personne ne meurt. La colonie a faim.', kind: 'info' };
        },
      },
    ],
  },
  {
    id: 'market',
    title: 'Marché orbital clandestin',
    icon: 'crystal',
    chain: { id: 'sky', stage: 2, doctrine: 'orbital' },
    text: "Un transporteur non identifié se place en orbite basse. Son pilote propose un échange : « Pas de questions, pas de trace. Vous avez besoin de ce que j'ai. »",
    choices: [
      {
        label: 'Vendre 30 ferrite contre 25 cristal',
        hint: 'Échange de ressources',
        flags: ['chain-sky-2'],
        apply: (s) => {
          if (!pay(s, 'metal', 30)) return { text: 'Vous n’avez pas assez de ferrite. Le pilote repart sans un mot.', kind: 'bad' };
          s.resources.crystal += 25;
          return { text: 'La cargaison de cristal est déposée dans la plaine. Aucun reçu, aucune signature.', kind: 'good' };
        },
      },
      {
        label: 'Vendre 25 cristal contre 42 ferrite',
        hint: 'Échange de ressources',
        flags: ['chain-sky-2'],
        apply: (s) => {
          if (!pay(s, 'crystal', 25)) return { text: 'Pas assez de cristal. Le pilote hausse les épaules et coupe la liaison.', kind: 'bad' };
          s.resources.metal += 42;
          return { text: 'Quarante-deux tonnes de ferrite tombent du ciel, larguées sans parachute.', kind: 'good' };
        },
      },
      {
        label: 'Refuser le contact',
        hint: 'Moral +4',
        flags: ['chain-sky-2'],
        apply: (s) => {
          s.morale += 4;
          return { text: 'La colonie reste propre. Les colons apprécient la prudence.', kind: 'info' };
        },
      },
    ],
  },
  {
    id: 'aurora',
    title: 'Aurore ionique',
    icon: 'morale',
    chain: { id: 'sky', stage: 3, doctrine: 'orbital' },
    text: "Le ciel de Xylos-9 s'embrase : des rideaux de lumière rose et cyan dansent au-dessus du dôme. Personne n'a jamais vu ça sur Terre.",
    choices: [
      {
        label: 'Célébrer sous les voiles',
        hint: 'Moral +14 · −12 nourriture',
        flags: ['chain-sky-3'],
        apply: (s) => {
          pay(s, 'food', 12);
          s.morale += 14;
          return { text: 'Les colons sortent malgré les protocoles. On chante, on boit, on oublie la Terre un instant.', kind: 'good' };
        },
      },
      {
        label: 'Étudier le phénomène',
        hint: '+32 recherche',
        flags: ['chain-sky-3'],
        apply: (s) => {
          s.resources.research += 32;
          return { text: 'Les spectromètres enregistrent une signature inédite. Une thèse entière naît en une nuit.', kind: 'good' };
        },
      },
    ],
  },
  {
    id: 'mind',
    title: 'Intelligence xéno',
    icon: 'research',
    chain: { id: 'memory', stage: 2, doctrine: 'xeno' },
    text: "Les monolithes se sont réorganisés pendant la nuit. Ils forment maintenant un motif qui ressemble à une phrase — dans une langue que personne n'a enseignée à vos colons.",
    choices: [
      {
        label: 'Communiquer',
        hint: '+85 recherche · R&D +30 % (6 cycles)',
        flags: ['chain-memory-2'],
        apply: (s) => {
          s.resources.research += 85;
          addMod(s, 'mind', 'Dialogue xéno', 6, { research: 1.3 });
          s.morale += 4;
          return { text: 'La réponse arrive en rêve, à trois chercheurs à la fois. Le laboratoire ne dort plus.', kind: 'good' };
        },
      },
      {
        label: 'Purger le réseau',
        hint: 'Moral +10 · −12 biomasse',
        flags: ['chain-memory-2'],
        apply: (s) => {
          pay(s, 'biomass', 12);
          s.morale += 10;
          return { text: 'Les monolithes sont recouverts de résine. Les rêves s’arrêtent. La colonie se sent chez elle.', kind: 'info' };
        },
      },
    ],
  },
  {
    id: 'supply',
    title: 'Capsule de ravitaillement',
    icon: 'core',
    chain: { id: 'sky', stage: 1, doctrine: 'orbital' },
    text: "Une capsule de l'orbiteur dérive hors trajectoire et s'écrase à deux kilomètres. Le transpondeur clignote encore : il reste peut-être de quoi tenir un mois.",
    choices: [
      {
        label: 'Récupérer la cargaison',
        hint: '+42 ferrite · +28 nourriture',
        flags: ['chain-sky-1'],
        apply: (s) => {
          s.resources.metal += 42;
          s.resources.food += 28;
          return { text: 'La capsule contenait des rations et des plaques de blindage. Une bonne journée.', kind: 'good' };
        },
      },
      {
        label: 'Analyser l’épave',
        hint: '+48 recherche · +14 cristal',
        flags: ['chain-sky-1'],
        apply: (s) => {
          s.resources.research += 48;
          s.resources.crystal += 14;
          return { text: 'Le cœur de la capsule est un cristal de navigation. Vos ingénieurs en tirent des données précieuses.', kind: 'good' };
        },
      },
    ],
  },
  {
    id: 'quake',
    title: 'Séisme profond',
    icon: 'power',
    chain: { id: 'crew', stage: 2 },
    text: "La croûte tremble pendant onze secondes. Les capteurs des fondations hurlent. Une deuxième secousse est probable dans les prochaines heures.",
    choices: [
      {
        label: 'Consolider les fondations',
        hint: '−32 ferrite · aucun dégât',
        flags: ['chain-crew-2'],
        apply: (s) => {
          const ok = pay(s, 'metal', 32);
          if (ok) {
            s.morale += 4;
            return { text: 'Les vérins hydrauliques absorbent la secousse. Aucune fissure.', kind: 'good' };
          }
          addMod(s, 'quake', 'Fondations fragiles', 6, { solar: 0.7 });
          return { text: 'Pas assez de ferrite. Les voiles vibrent encore : solaire −30 %.', kind: 'bad' };
        },
      },
      {
        label: 'Ignorer les capteurs',
        hint: 'Solaire −30 % pendant 6 cycles',
        flags: ['chain-crew-2'],
        apply: (s) => {
          addMod(s, 'quake', 'Fondations fragiles', 6, { solar: 0.7 });
          return { text: 'La secousse passe. Les mâts solaires sont de travers, mais tiennent.', kind: 'bad' };
        },
      },
    ],
  },
  {
    id: 'dream',
    title: 'Rêves partagés',
    icon: 'morale',
    chain: { id: 'memory', stage: 3, doctrine: 'xeno' },
    text: "Depuis trois nuits, tous les colons font le même rêve : une plaine de verre sous deux lunes, et une voix qui compte à rebours dans une langue oubliée.",
    choices: [
      {
        label: 'Écouter les colons',
        hint: 'Moral +15 · +18 recherche',
        flags: ['chain-memory-3'],
        apply: (s) => {
          s.morale += 15;
          s.resources.research += 18;
          return { text: 'Le récit collectif devient objet d’étude. La colonie se serre les coudes.', kind: 'good' };
        },
      },
      {
        label: 'Administrer des sédatifs',
        hint: 'Moral +4 · productivité préservée',
        flags: ['chain-memory-3'],
        apply: (s) => {
          s.morale += 4;
          return { text: 'Les nuits redeviennent silencieuses. Personne ne parle plus des deux lunes.', kind: 'info' };
        },
      },
    ],
  },
];

function chainReady(event: GameEvent, history: string[], flags: string[], doctrine: Doctrine | null) {
  if (!event.chain || history.includes(event.id)) return false;
  if (event.chain.doctrine && event.chain.doctrine !== doctrine) return false;
  if (event.chain.stage === 1) return !flags.includes(`chain-${event.chain.id}-1`);
  const previous = `chain-${event.chain.id}-${event.chain.stage - 1}`;
  return flags.includes(previous);
}

/** Story beats take priority when the previous choice opened the next door. */
export function pickEvent(
  history: string[],
  flags: string[] = [],
  doctrine: Doctrine | null = null,
): GameEvent {
  const nextBeat = EVENTS.filter((e) => chainReady(e, history, flags, doctrine)).sort(
    (a, b) => (b.chain?.stage ?? 0) - (a.chain?.stage ?? 0),
  )[0];
  if (nextBeat) return nextBeat;

  const randomPool = EVENTS.filter((e) => !e.once && !e.chain);
  const unseen = randomPool.filter((e) => !history.includes(e.id));
  const pool = unseen.length ? unseen : randomPool;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function storyChainOf(eventId: string | null): StoryChainId | null {
  if (!eventId) return null;
  return EVENTS.find((event) => event.id === eventId)?.chain?.id ?? null;
}
