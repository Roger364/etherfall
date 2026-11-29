import { useMemo, useRef, useState } from 'react';
import { BUILDINGS, TERRAIN, isDay } from '../game/data';
import { networkInfo, previewPlacement } from '../game/engine';
import { DIRS, HEX_SIZE, axialToPixel, hash01, hexCorners, tileKey } from '../game/hex';
import type { GameState, Tile } from '../game/types';
import { useGame } from '../game/store';
import { useI18n } from '../game/i18nProvider';
import { IconPaths } from './Icon';

const SIZE = HEX_SIZE;
const PAD = 30;
const PLATE = hexCorners(SIZE - 2.4);
const INNER = hexCorners(SIZE - 7);
const CENTER = hexCorners(SIZE - 3.6);

const CAT_COLOR: Record<string, string> = {
  extraction: '#00f0ff',
  energie: '#f9f002',
  vie: '#39ff9e',
  science: '#ff2a6d',
  defense: '#ff8a3d',
  protocole: '#b026ff',
};

function fits(s: GameState, t: Tile, id: string) {
  const def = BUILDINGS[id];
  if (!def) return false;
  if (t.building || t.terrain === 'rift') return false;
  if (t.landmark && !t.landmarkUsed) return false;
  if (def.terrain && !def.terrain.includes(t.terrain)) return false;
  if (def.requiresTech && !s.techs.includes(def.requiresTech)) return false;
  if (def.unique && Object.values(s.tiles).some((x) => x.building === def.id)) return false;
  return true;
}

function TileArt({ t }: { t: Tile }) {
  const r = (salt: number) => hash01(t.key, salt);

  if (t.terrain === 'xenoflore') {
    return (
      <g>
        {[0, 1, 2, 3].map((i) => {
          const ang = r(i) * Math.PI * 2;
          const d = 5 + r(i + 10) * 11;
          const x = Math.cos(ang) * d;
          const y = Math.sin(ang) * d * 0.85 + 2;
          const s = 0.7 + r(i + 20) * 0.7;
          return (
            <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})`}>
              <circle cx="0" cy="-5" r="4.6" fill="#39ff9e" opacity="0.13" />
              <path d="M0 3C-2.2 -0.5 -1.4 -3.6 0 -5.6" stroke="#8dffcf" strokeWidth="0.9" fill="none" opacity="0.62" />
              <circle cx="0" cy="-5.6" r="1.5" fill="#d6ffe9" opacity="0.85" />
            </g>
          );
        })}
      </g>
    );
  }

  if (t.terrain === 'crystal') {
    return (
      <g>
        {[0, 1, 2].map((i) => {
          const ang = r(i) * Math.PI * 2;
          const d = 4 + r(i + 10) * 9;
          const x = Math.cos(ang) * d;
          const y = Math.sin(ang) * d * 0.8 + 3;
          const s = 0.7 + r(i + 20) * 0.8;
          const rot = -30 + r(i + 30) * 60;
          return (
            <g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(0)}) scale(${s.toFixed(2)})`}>
              <path d="M0 0L2.6 -7.4 0 -13 -2.6 -7.4Z" fill="#d54cff" opacity="0.5" />
              <path d="M0 0L2.6 -7.4 0 -13Z" fill="#ffd6ff" opacity="0.65" />
              <path d="M0 0L2.6 -7.4 0 -13 -2.6 -7.4Z" fill="none" stroke="#fff0ff" strokeWidth="0.4" opacity="0.5" />
            </g>
          );
        })}
      </g>
    );
  }

  if (t.terrain === 'ice') {
    return (
      <g>
        {[0, 1, 2].map((i) => {
          const y = -8 + i * 7 + r(i) * 3;
          const x = -8 + r(i + 5) * 10;
          return (
            <path
              key={i}
              d={`M${x} ${y}q${5 + r(i + 9) * 6} -3 ${11 + r(i + 2) * 4} 0`}
              fill="none"
              stroke="#7ff6ff"
              strokeWidth="0.85"
              opacity={0.18 + r(i + 4) * 0.18}
            />
          );
        })}
        <path d="M-12 9q7 -2.5 14 0t10 0" fill="none" stroke="#d6ffff" strokeWidth="0.7" opacity="0.16" />
      </g>
    );
  }

  if (t.terrain === 'iron') {
    return (
      <g>
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const ang = r(i) * Math.PI * 2;
          const d = 4 + r(i + 10) * 11;
          return (
            <circle
              key={i}
              cx={(Math.cos(ang) * d).toFixed(1)}
              cy={(Math.sin(ang) * d * 0.8 + 3).toFixed(1)}
              r={(0.5 + r(i + 20) * 1.1).toFixed(2)}
              fill="#ffb03a"
              opacity={0.2 + r(i + 30) * 0.28}
            />
          );
        })}
        <path d="M-11 6L-3 0l6 3 5-4" fill="none" stroke="#ff8a3d" strokeWidth="0.8" opacity="0.22" />
      </g>
    );
  }

  if (t.terrain === 'rift') {
    return (
      <g>
        <path d="M0 -18L13 -4 8 15 -8 17 -14 3Z" fill="#03020a" opacity="0.85" />
        <path
          d={`M${-9 + r(1) * 4} ${-6 + r(2) * 5}L${-2 + r(3) * 3} ${2 + r(4) * 4}L${3 + r(5) * 4} ${-1 + r(6) * 5}L${9 + r(7) * 2} ${8 + r(8) * 3}`}
          fill="none"
          stroke="#ff2a6d"
          strokeWidth="0.9"
          opacity="0.5"
        />
        <ellipse cx="0" cy="6" rx="11" ry="6" fill="#ff2a6d" opacity="0.07" />
      </g>
    );
  }

  if (t.terrain === 'ruins') {
    return (
      <g>
        {[0, 1, 2].map((i) => {
          const x = -8 + i * 7 + r(i) * 2;
          const h = 6 + r(i + 4) * 9;
          const w = 2.4 + r(i + 7) * 1.6;
          return (
            <g key={i} transform={`translate(${x.toFixed(1)} 4) rotate(${(-12 + r(i + 3) * 24).toFixed(0)})`}>
              <rect x={-w / 2} y={-h} width={w} height={h} fill="#f9f002" opacity="0.3" />
              <rect x={-w / 2} y={-h} width={w / 2.2} height={h} fill="#feffa8" opacity="0.22" />
            </g>
          );
        })}
        <path d="M-12 10h24" stroke="#f9f002" strokeWidth="0.5" opacity="0.2" />
      </g>
    );
  }

  return (
    <g>
      {[0, 1, 2, 3].map((i) => {
        const ang = r(i) * Math.PI * 2;
        const d = 4 + r(i + 10) * 12;
        return (
          <circle
            key={i}
            cx={(Math.cos(ang) * d).toFixed(1)}
            cy={(Math.sin(ang) * d * 0.8 + 3).toFixed(1)}
            r={(0.45 + r(i + 20) * 0.9).toFixed(2)}
            fill="#8f7fd0"
            opacity={0.1 + r(i + 30) * 0.16}
          />
        );
      })}
    </g>
  );
}

export function Board() {
  const { state: s, dispatch } = useGame();
  const { t, tr } = useI18n();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ tile: Tile; x: number; y: number } | null>(null);

  const tiles = useMemo(() => Object.values(s.tiles), [s.tiles]);

  const bounds = useMemo(() => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const t of tiles) {
      const p = axialToPixel(t.q, t.r);
      minX = Math.min(minX, p.x - SIZE * 0.95);
      maxX = Math.max(maxX, p.x + SIZE * 0.95);
      minY = Math.min(minY, p.y - SIZE);
      maxY = Math.max(maxY, p.y + SIZE);
    }
    return { x: minX - PAD, y: minY - PAD, w: maxX - minX + PAD * 2, h: maxY - minY + PAD * 2 };
  }, [tiles]);

  const onMove = (e: React.MouseEvent, tile: Tile) => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setHover((prev) =>
      prev && prev.tile.key === tile.key && Math.abs(prev.x - x) < 1.5 && Math.abs(prev.y - y) < 1.5
        ? prev
        : { tile, x, y },
    );
  };

  const night = !isDay(s);
  const buildDef = s.buildMode ? BUILDINGS[s.buildMode] : null;
  const hoverKey = hover?.tile.key;

  const netInfo = useMemo(
    () => (hover?.tile.building ? networkInfo(s, hover.tile.key) : null),
    [s, hoverKey],
  );
  const previewInfo = useMemo(
    () =>
      s.buildMode && hoverKey && hover && fits(s, hover.tile, s.buildMode)
        ? previewPlacement(s, s.buildMode, hoverKey)
        : null,
    [s, s.buildMode, hoverKey],
  );
  const networkPreview = previewInfo ?? netInfo;

  /* The tile layer is memoised so moving the pointer only re-renders the tooltip,
     not the 127 hexes and their ornaments. */
  const boardTiles = useMemo(
    () =>
      tiles.map((t) => {
        const p = axialToPixel(t.q, t.r);
        const isSel = s.selection === t.key;
        const placeable = s.buildMode ? fits(s, t, s.buildMode) : false;
        const dim = !!s.buildMode && !placeable;
        const def = t.building ? BUILDINGS[t.building] : null;
        const eff = s.eff[t.key] ?? 0;
        const color = def ? CAT_COLOR[def.category] : '#00f0ff';
        return (
          <g
            key={t.key}
            data-key={t.key}
            transform={`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`}
            className={`hex ${isSel ? 'sel' : ''} ${placeable ? 'can' : ''} ${dim ? 'dim' : ''}`}
            onClick={() => {
              if (s.buildMode) dispatch({ type: 'place', key: t.key });
              else dispatch({ type: 'select', key: t.key });
            }}
            onMouseMove={(e) => onMove(e, t)}
            onMouseEnter={(e) => onMove(e, t)}
          >
            <g className="plate">
              <polygon points={PLATE} fill={`url(#tg-${t.terrain})`} stroke={TERRAIN[t.terrain].edge} strokeWidth="0.8" />
              <polygon points={PLATE} fill="url(#grain)" opacity="0.35" />
              <TileArt t={t} />
              {t.landmark && (
                <g className={`landmark-mark ${t.landmarkUsed ? 'used' : ''}`} transform="translate(12 -11)">
                  <circle r="5.5" fill="#07020d" stroke="#f9f002" strokeWidth="0.7" opacity="0.85" />
                  <path d="M0 -3.2L3 0 0 3.2 -3 0Z" fill="#f9f002" opacity="0.9" />
                </g>
              )}
              <polygon points={INNER} fill="none" stroke="#ffffff" strokeOpacity="0.045" strokeWidth="0.8" />
              {placeable && (
                <polygon
                  points={CENTER}
                  className="placeable-ring"
                  fill="#00f0ff"
                  fillOpacity="0.08"
                  stroke="#00f0ff"
                  strokeWidth="1.2"
                />
              )}
              {isSel && (
                <polygon points={PLATE} fill="none" stroke="#9bfaff" strokeWidth="1.4" className="sel-ring" />
              )}

              {def && eff > 0.02 && (
                <g opacity="0.5">
                  {DIRS.slice(0, 3).map(([dq, dr]) => {
                    const nk = tileKey(t.q + dq, t.r + dr);
                    const nt = s.tiles[nk];
                    if (!nt?.building) return null;
                    if ((s.eff[nk] ?? 0) <= 0.02) return null;
                    const np = axialToPixel(nt.q, nt.r);
                    return (
                      <line
                        key={nk}
                        x1={0}
                        y1={0}
                        x2={np.x - p.x}
                        y2={np.y - p.y}
                        stroke="#00f0ff"
                        strokeWidth="1"
                        strokeOpacity="0.35"
                      />
                    );
                  })}
                </g>
              )}

              {def && (
                <g className="bld" style={{ color }}>
                  {t.building === 'core' && <circle r="26" fill="url(#core-halo)" />}
                  <circle
                    r={t.building === 'core' ? 21 : 16}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.16"
                    strokeWidth="0.8"
                    strokeDasharray="2 4"
                  />
                  <circle
                    r={t.building === 'core' ? 15 : 12.6}
                    fill="rgba(4,6,12,0.9)"
                    stroke="currentColor"
                    strokeOpacity="0.62"
                    strokeWidth="1"
                  />
                  <g
                    transform={
                      t.building === 'core'
                        ? 'translate(-11.2 -11.2) scale(0.935)'
                        : 'translate(-9.4 -9.4) scale(0.785)'
                    }
                  >
                    <IconPaths name={def.id} />
                  </g>
                  {t.building === 'core' && (
                    <circle r="20" fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1">
                      <animate attributeName="r" values="15;21;15" dur="7s" repeatCount="indefinite" />
                      <animate
                        attributeName="stroke-opacity"
                        values="0.14;0.04;0.14"
                        dur="7s"
                        repeatCount="indefinite"
                      />
                    </circle>
                  )}
                  {eff <= 0.02 && (
                    <g transform="translate(8.5 -9.5)">
                      <circle r="3.4" fill="#ff3864" stroke="#05060c" strokeWidth="1" />
                      <path d="M0 -1.4v1.6" stroke="#170307" strokeWidth="1" strokeLinecap="round" />
                    </g>
                  )}
                </g>
              )}
            </g>
          </g>
        );
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tiles, s.selection, s.buildMode, s.eff, s.techs, s.tiles],
  );

  return (
    <div className="board-shell" ref={wrapRef} onMouseLeave={() => setHover(null)}>
      <svg
        className="board-svg"
        viewBox={`${bounds.x} ${bounds.y} ${bounds.w} ${bounds.h}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={t('board.aria')}
      >
        <defs>
          {Object.values(TERRAIN).map((t) => (
            <radialGradient key={t.id} id={`tg-${t.id}`} cx="36%" cy="26%" r="88%">
              <stop offset="0%" stopColor={t.color} />
              <stop offset="62%" stopColor={t.color} />
              <stop offset="100%" stopColor={t.edge} />
            </radialGradient>
          ))}
          <radialGradient id="core-halo">
            <stop offset="0%" stopColor="#00f0ff" stopOpacity="0.3" />
            <stop offset="55%" stopColor="#00f0ff" stopOpacity="0.07" />
            <stop offset="100%" stopColor="#00f0ff" stopOpacity="0" />
          </radialGradient>
          <pattern id="grain" width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="3" r="0.5" fill="#ffffff" opacity="0.28" />
            <circle cx="6.5" cy="7" r="0.4" fill="#ffffff" opacity="0.18" />
          </pattern>
        </defs>

        {/* planet limb glow behind the whole board */}
        <ellipse
          cx={bounds.x + bounds.w / 2}
          cy={bounds.y + bounds.h / 2}
          rx={bounds.w * 0.42}
          ry={bounds.h * 0.42}
          fill="url(#core-halo)"
          opacity="0.55"
        />

        {boardTiles}
      </svg>

      {night && <div className="night-veil" />}

      {buildDef && (
        <div className="board-badge">
          <span className="dot-live" /> {t('board.placement', { name: tr(buildDef.name) })}
        </div>
      )}

      <div className="board-legend">
        {(['xenoflore', 'crystal', 'ice', 'iron'] as const).map((id) => (
          <span key={id} className="lg">
            <i style={{ background: TERRAIN[id].glow }} />
            {tr(TERRAIN[id].short)}
          </span>
        ))}
      </div>

      {hover && (
        <div
          className="tooltip"
          style={{
            left: Math.max(8, Math.min(hover.x + 16, (wrapRef.current?.clientWidth ?? 800) - 226)),
            top: hover.y + 18,
          }}
        >
          <div className="tt-head">
            <span className="tt-name">{tr(TERRAIN[hover.tile.terrain].name)}</span>
            {hover.tile.richness > 0 && (
              <span className="pips">
                {[1, 2, 3].map((i) => (
                  <i key={i} className={hover.tile.richness >= i ? 'on' : ''} />
                ))}
              </span>
            )}
          </div>
          {hover.tile.building ? (
            <div className="tt-sub">
              {tr(BUILDINGS[hover.tile.building].name)}
              {(s.eff[hover.tile.key] ?? 0) <= 0.02 ? t('board.offlineSuffix') : ''}
            </div>
          ) : (
            <div className="tt-sub">
              {TERRAIN[hover.tile.terrain].resource
                ? t('board.deposit', { x: tr(TERRAIN[hover.tile.terrain].short) })
                : hover.tile.terrain === 'rift'
                  ? t('board.noBuild')
                  : t('board.free')}
            </div>
          )}
          {networkPreview && (
            <div className="tt-net">
              <div className="tt-net-head">
                <span>{previewInfo ? t('board.preview') : t('board.network')}</span>
                <b className={networkPreview.connected ? 'ok' : 'bad'}>
                  {networkPreview.connected ? t('board.netConnected') : t('board.netOffline')}
                </b>
              </div>
              <span>
                {t('board.netSynergy', {
                  n: networkPreview.neighbors,
                  pct: Math.round(networkPreview.synergy * 100),
                })}
              </span>
              <span>
                {t('board.previewEfficiency', {
                  pct: Math.round(networkPreview.efficiency * 100),
                })}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
