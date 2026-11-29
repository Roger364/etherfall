import type { ReactNode } from 'react';

export const ICONS: Record<string, ReactNode> = {
  metal: (
    <>
      <path d="M4 15l4-9h8l4 9z" />
      <path d="M8 15l2 5h4l2-5" />
      <path d="M8 6l4 9 4-9" />
    </>
  ),
  crystal: (
    <>
      <path d="M12 2l6.5 7.5L12 22 5.5 9.5z" />
      <path d="M5.5 9.5h13" />
    </>
  ),
  biomass: (
    <>
      <path d="M12 21c0-6.5 3.4-10.8 8.5-12-.8 7.6-4.2 11-8.5 12z" />
      <path d="M12 21C8.2 17 5 11.7 3.5 7.5 8.8 8.7 12 13.4 12 21z" />
    </>
  ),
  water: <path d="M12 3s6.2 6.7 6.2 11.3A6.2 6.2 0 1 1 5.8 14.3C5.8 9.7 12 3 12 3z" />,
  food: (
    <>
      <path d="M6.5 3h11l-1.2 6.4H7.7z" />
      <path d="M7.7 9.4V18a3 3 0 0 0 3 3h2.6a3 3 0 0 0 3-3V9.4" />
      <path d="M9.8 14h4.4" />
    </>
  ),
  research: (
    <>
      <circle cx="12" cy="12" r="2.6" />
      <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(30 12 12)" />
      <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-30 12 12)" />
    </>
  ),
  population: (
    <>
      <circle cx="9" cy="8" r="3.1" />
      <path d="M3 20c0-3.4 2.7-6.1 6-6.1s6 2.7 6 6.1" />
      <circle cx="17.2" cy="9" r="2.3" />
      <path d="M15.6 14.3c3 .2 5.4 2.6 5.4 5.7" />
    </>
  ),
  morale: (
    <>
      <path d="M2.5 12h4l2.2-5 3.3 10 2.4-5h7.1" />
    </>
  ),
  power: <path d="M13.2 2L4 14.1h5.9L8.8 22l9.4-12.1h-6z" />,
  defense: (
    <>
      <path d="M12 2.6l8.2 3v6.1c0 5.1-3.5 8.4-8.2 9.7-4.7-1.3-8.2-4.6-8.2-9.7V5.6z" />
      <path d="M9 11.6h6M12 8.6v6" />
    </>
  ),
  core: (
    <>
      <path d="M12 2l8.6 5v10L12 22l-8.6-5V7z" />
      <path d="M12 7.2l4.1 2.5v4.6L12 16.8l-4.1-2.5V9.7z" />
      <path d="M12 2v5.2M12 16.8V22" />
    </>
  ),
  solar_array: (
    <>
      <path d="M4.6 19.2L9.4 4.8h5.2l4.8 14.4z" />
      <path d="M6.4 13.4h11.2" />
      <path d="M9.4 4.8l-1 14.4M14.6 4.8l1 14.4" />
    </>
  ),
  relay: (
    <>
      <path d="M12 21.5V11" />
      <circle cx="12" cy="8" r="2.8" />
      <path d="M6.2 13.4a7.2 7.2 0 0 1 0-10.8M17.8 2.6a7.2 7.2 0 0 1 0 10.8" />
      <path d="M9.8 11.4l2.2 2.1 2.2-2.1" />
    </>
  ),
  biomass_extractor: (
    <>
      <path d="M4 20.5V9l8-5.2 8 5.2v11.5z" />
      <path d="M12 20.5v-5.2" />
      <path d="M8 13c2.2 0 4 1.4 4 4.2M16 13c-2.2 0-4 1.4-4 4.2" />
    </>
  ),
  crystal_harvester: (
    <>
      <path d="M12 2l6.8 7.6L12 22 5.2 9.6z" />
      <path d="M5.2 9.6h13.6M12 2v20" />
    </>
  ),
  iron_mine: (
    <>
      <path d="M2.5 21h19" />
      <path d="M5 21l6-16 8 16" />
      <path d="M9 13h6" />
      <path d="M8.4 16.6h7.2" />
    </>
  ),
  cryo_pump: (
    <>
      <rect x="3.6" y="3.6" width="16.8" height="16.8" rx="3.4" />
      <path d="M12 7.2v9.6M8.4 10.2L12 7.2l3.6 3M8.4 13.8l3.6 3 3.6-3" />
    </>
  ),
  hydroponics: (
    <>
      <path d="M3 13.4a9 9 0 0 1 18 0" />
      <path d="M2.2 13.4h19.6v5.8H2.2z" />
      <path d="M12 19.2v-5" />
      <path d="M12 14.2c-3.1 0-4.2-2.1-4.2-4.2 3.1 0 4.2 2.1 4.2 4.2zM12 14.2c3.1 0 4.2-2.1 4.2-4.2-3.1 0-4.2 2.1-4.2 4.2z" />
    </>
  ),
  habitat: (
    <>
      <path d="M2.8 19.4a9.2 9.2 0 0 1 18.4 0z" />
      <path d="M1.8 19.4h20.4" />
      <path d="M9.2 19.4v-3.8h5.6v3.8" />
    </>
  ),
  lab: (
    <>
      <path d="M9.2 2.6h5.6" />
      <path d="M10.2 2.6v7.2L5.2 19a2 2 0 0 0 1.7 3h10.2a2 2 0 0 0 1.7-3l-5-9.2V2.6" />
      <path d="M8 15.4h8" />
    </>
  ),
  infirmary: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="4.2" />
      <path d="M12 7.4v9.2M7.4 12h9.2" />
    </>
  ),
  fusion_reactor: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <circle cx="12" cy="12" r="3.2" />
      <path d="M12 3.8v3M12 17.2v3M3.8 12h3M17.2 12h3" />
    </>
  ),
  turret: (
    <>
      <path d="M4 20.4h16" />
      <path d="M7.2 20.4V10l4.8-4 4.8 4v10.4" />
      <path d="M12 10V3.6" />
      <path d="M9 14.2h6" />
    </>
  ),
  beacon: (
    <>
      <path d="M9 21.4L12 2.6l3 18.8z" />
      <path d="M6.2 21.4h11.6" />
      <path d="M12 2.6V.8M6.4 6.2L4.8 4.6M17.6 6.2l1.6-1.6" />
    </>
  ),
  wind_turbine: (
    <>
      <path d="M12 21v-8" />
      <circle cx="12" cy="10" r="1.6" />
      <path d="M12 8.4V3M13.4 10.8l4.6 2.6M10.6 10.8l-4.6 2.6" />
    </>
  ),
  geothermal_tap: (
    <>
      <path d="M3 20h18M5 16h14M7 12h10" />
      <path d="M12 10V3M9.4 5.6L12 3l2.6 2.6" />
    </>
  ),
  water_recycler: (
    <>
      <path d="M12 3s5 5.4 5 9a5 5 0 1 1-10 0c0-3.6 5-9 5-9z" />
      <path d="M9.5 12.5a2.5 2.5 0 0 0 2.5 2.5" />
      <path d="M4 6.5a8.5 8.5 0 0 1 2-3M20 6.5a8.5 8.5 0 0 0-2-3" />
    </>
  ),
  atmo_condenser: (
    <>
      <path d="M6 15a4 4 0 0 1 .5-8 5 5 0 0 1 9.5 1A3.5 3.5 0 0 1 19 15z" />
      <path d="M12 18v3M10 20l2 2 2-2" />
    </>
  ),
  food_vats: (
    <>
      <path d="M6 5h12v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z" />
      <path d="M6 9h12M9 3v2M15 3v2" />
      <circle cx="10" cy="13" r="1" />
      <circle cx="14" cy="16" r="1" />
    </>
  ),
  research_annex: (
    <>
      <path d="M9 3h6M10 3v6l-4 8a2 2 0 0 0 1.8 3h8.4a2 2 0 0 0 1.8-3l-4-8V3" />
      <circle cx="12" cy="14.5" r="2" />
      <path d="M8 16h8" />
    </>
  ),
  shield_generator: (
    <>
      <path d="M12 2.6l8 3v5.7c0 4.8-3.3 7.9-8 9.1-4.7-1.2-8-4.3-8-9.1V5.6z" />
      <path d="M12 8v6M9.5 11.5h5" />
    </>
  ),
  drone_hub: (
    <>
      <path d="M4 4h4M16 4h4M4 20h4M16 20h4" />
      <circle cx="12" cy="12" r="3" />
      <path d="M6 6l3 3M18 6l-3 3M6 18l3-3M18 18l-3-3" />
    </>
  ),
  archive_vault: (
    <>
      <path d="M4 6h16v14H4z" />
      <path d="M4 6l8-3 8 3" />
      <path d="M9 11h6M9 15h6" />
    </>
  ),
  sound: (
    <>
      <path d="M4 9h3.2L12.5 5v14L7.2 15H4z" />
      <path d="M16.2 8.6a4.6 4.6 0 0 1 0 6.8" />
      <path d="M18.8 5.6a8.4 8.4 0 0 1 0 12.8" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9h3.2L12.5 5v14L7.2 15H4z" />
      <path d="M16.2 9.2l5 5.6M21.2 9.2l-5 5.6" />
    </>
  ),
  expand: (
    <>
      <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
    </>
  ),
  collapse: (
    <>
      <path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1" />
      <circle cx="15" cy="7" r="2" />
      <circle cx="9" cy="12" r="2" />
      <circle cx="17" cy="17" r="2" />
    </>
  ),
  menu: (
    <>
      <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
    </>
  ),
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="ico" aria-hidden="true">
      {ICONS[name] ?? ICONS.core}
    </svg>
  );
}

export function IconPaths({ name }: { name: string }) {
  return <g className="ico">{ICONS[name] ?? ICONS.core}</g>;
}
