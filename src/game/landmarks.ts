import type { GameState, LogKind, TerrainId } from './types';

export interface LandmarkChoice {
  label: string;
  hint: string;
  apply: (s: GameState) => { text: string; kind: LogKind };
}

export interface LandmarkDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  choices: LandmarkChoice[];
}

/** One-use stories placed on the map, two per site. */
export const LANDMARKS: Record<string, LandmarkDef> = {
  'probe-wreck': {
    id: 'probe-wreck',
    name: 'Épave de sonde',
    icon: 'core',
    desc: 'Une coque de sonde affleure sous la cendre. Son transpondeur clignote encore, comme un dernier souffle.',
    choices: [
      {
        label: 'Fouiller la coque',
        hint: '+35 ferrite · +12 R&D',
        apply: (s) => {
          s.resources.metal += 35;
          s.resources.research += 12;
          return {
            text: 'Les panneaux cèdent. Sous la coque, un compartiment intact : du ferrite et des relevés encore lisibles.',
            kind: 'good',
          };
        },
      },
      {
        label: 'Écouter la balise',
        hint: '+22 R&D · entrée xéno',
        apply: (s) => {
          s.resources.research += 22;
          return {
            text: 'La balise répète une coordonnée qui n’existe pas sur vos cartes. Les chercheurs la consignent avec soin.',
            kind: 'info',
          };
        },
      },
    ],
  },
  monolith: {
    id: 'monolith',
    name: 'Monolithe de veille',
    icon: 'crystal',
    desc: 'Une lame de cristal haut comme trois colons. Sa surface change quand personne ne la regarde.',
    choices: [
      {
        label: 'Lire les glyphes',
        hint: '+28 R&D · moral +3',
        apply: (s) => {
          s.resources.research += 28;
          s.morale += 3;
          return {
            text: 'Les glyphes se réorganisent en une phrase : « Vous êtes arrivés plus tôt que les autres. »',
            kind: 'good',
          };
        },
      },
      {
        label: 'Toucher la pierre',
        hint: '+12 biomasse · moral −2',
        apply: (s) => {
          s.resources.biomass += 12;
          s.morale -= 2;
          return {
            text: 'La pierre est tiède. Pendant une seconde, chaque colon voit la même plaine sous deux lunes.',
            kind: 'info',
          };
        },
      },
    ],
  },
  geyser: {
    id: 'geyser',
    name: 'Geyser de méthane',
    icon: 'water',
    desc: 'Une colonne de vapeur jaillit du glacier à intervalles réguliers. Le sol tremble avant chaque éruption.',
    choices: [
      {
        label: 'Capter la vapeur',
        hint: '+30 eau · pas de risque',
        apply: (s) => {
          s.resources.water += 30;
          return {
            text: 'Les condensateurs se remplissent. L’eau a un goût de pierre, mais elle est propre.',
            kind: 'good',
          };
        },
      },
      {
        label: 'Sonder la cheminée',
        hint: '+18 cristal · moral −3',
        apply: (s) => {
          s.resources.crystal += 18;
          s.morale -= 3;
          return {
            text: 'Le forage ramène des éclats de cristal et une odeur qui donne mal à la tête à toute la colonie.',
            kind: 'bad',
          };
        },
      },
    ],
  },
  ruin: {
    id: 'ruin',
    name: 'Ruine des premiers colons',
    icon: 'archive_vault',
    desc: 'Des murs trop droits pour être naturels. Quelqu’un a vécu ici avant vous, et n’est jamais reparti.',
    choices: [
      {
        label: 'Descendre dans la citerne',
        hint: '+25 ferrite · +18 R&D',
        apply: (s) => {
          s.resources.metal += 25;
          s.resources.research += 18;
          return {
            text: 'La citerne contient des outils, un journal et assez de pièces pour réparer une nacelle.',
            kind: 'good',
          };
        },
      },
      {
        label: 'Honorer les noms',
        hint: 'moral +12',
        apply: (s) => {
          s.morale += 12;
          return {
            text: 'Les noms sont gravés dans le basalte. La colonie ajoute le sien, puis remonte en silence.',
            kind: 'good',
          };
        },
      },
    ],
  },
};

/** Each biome points at the story that belongs there. */
export function landmarkForTerrain(terrain: TerrainId): string {
  if (terrain === 'ice') return 'geyser';
  if (terrain === 'crystal' || terrain === 'xenoflore') return 'monolith';
  if (terrain === 'ruins') return 'ruin';
  return 'probe-wreck';
}
