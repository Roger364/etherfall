import { useEffect, useRef } from 'react';

export type AriaFaceState = 'idle' | 'listening' | 'thinking' | 'speaking';
export type AriaEmotion = 'neutral' | 'warm' | 'concerned' | 'focused';

const VERSION = '?v=3';

const PORTRAITS: Record<AriaEmotion, string> = {
  neutral: `/aria/portrait-neutral.jpg${VERSION}`,
  warm: `/aria/portrait-warm.jpg${VERSION}`,
  concerned: `/aria/portrait-concerned.jpg${VERSION}`,
  focused: `/aria/portrait-focused.jpg${VERSION}`,
};

const SPEAKING_PORTRAIT = `/aria/portrait-speaking.jpg${VERSION}`;

const portraits = new Map<AriaEmotion, HTMLImageElement>();
let speakingPatch: HTMLCanvasElement | null = null;
let loading = false;

const WORRIED =
  /(danger|risque|alerte|critique|urgent|menace|famine|déficit|deficit|hors réseau|perdu|échec|echec|attaque|bless|mort|catastroph|panne|baisse|pénurie|penurie)/;
const PLEASED =
  /(bravo|excellent|parfait|bien joué|réussi|reussi|victoire|stable|croissance|prospère|prospere|félicit|felicit|bonne nouvelle|solide|serein)/;
const ANALYTICAL =
  /(analyse|données|donnees|estimation|calcul|rendement|production|prévision|prevision|priorité|priorite|construire|construction|recherche|technologie|diagnostic)/;

export function detectEmotion(text: string): AriaEmotion {
  const value = text.toLowerCase();
  if (WORRIED.test(value)) return 'concerned';
  if (PLEASED.test(value)) return 'warm';
  if (ANALYTICAL.test(value)) return 'focused';
  return 'neutral';
}

/** The speaking portrait differs from the neutral one only around the mouth. */
function makeMouthPatch(image: HTMLImageElement): HTMLCanvasElement | null {
  const width = image.naturalWidth || 1024;
  const height = image.naturalHeight || 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0, width, height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.save();
  ctx.translate(width * 0.5, height * 0.515);
  ctx.scale(width * 0.17, height * 0.105);
  const fade = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.55, 'rgba(255,255,255,0.96)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = fade;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  return canvas;
}

function loadPortraits() {
  if (loading || typeof window === 'undefined') return;
  loading = true;
  (Object.keys(PORTRAITS) as AriaEmotion[]).forEach((emotion) => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => portraits.set(emotion, image);
    image.src = PORTRAITS[emotion];
  });
  const speaking = new Image();
  speaking.decoding = 'async';
  speaking.onload = () => {
    speakingPatch = makeMouthPatch(speaking);
  };
  speaking.src = SPEAKING_PORTRAIT;
}

export function AriaFace({
  size = 48,
  state = 'idle',
  emotion = 'neutral',
  className = '',
}: {
  size?: number;
  state?: AriaFaceState;
  emotion?: AriaEmotion;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const emotionRef = useRef(emotion);
  stateRef.current = state;
  emotionRef.current = emotion;

  useEffect(() => {
    loadPortraits();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    let raf = 0;
    let last = performance.now();
    let level = 0;
    let mix = 1;
    let shown: AriaEmotion = emotionRef.current;
    let from: AriaEmotion | null = null;
    let lastEmotion = shown;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)) || 1 / 60;
      last = now;
      const t = now / 1000;
      const faceState = stateRef.current;
      const current = emotionRef.current;

      if (current !== lastEmotion) {
        from = shown;
        shown = current;
        lastEmotion = current;
        mix = 0;
      }
      if (from && mix < 1) {
        mix = Math.min(1, mix + dt / 0.42);
        if (mix >= 1) from = null;
      }

      // Speech-like envelope for the mouth and head, independent of the audio
      // graph: the native player is the source of truth for sound, this only
      // drives the portrait.
      const target =
        faceState === 'speaking'
          ? 0.34 + 0.46 * Math.abs(Math.sin(t * 10.2) * Math.sin(t * 3.1))
          : 0;
      level += (target - level) * (target > level ? 0.36 : 0.14);

      let dx = 0;
      let dy = 0;
      let tilt = 0;
      let scale = 1;
      if (!reduce) {
        if (faceState === 'thinking') {
          dx = Math.sin(t * 0.6) * 0.3;
          dy = Math.sin(t * 1.4) * 0.5;
          tilt = -0.7 + Math.sin(t * 0.8) * 0.5;
          scale = 1.004;
        } else if (faceState === 'speaking') {
          const amp = 0.6 + level * 1.6;
          dx = Math.sin(t * 2.6) * 0.35;
          dy = Math.sin(t * 6.8) * 0.6 * amp - level * 1.1;
          tilt = Math.sin(t * 3.4) * 0.3 + level * 0.18;
          scale = 1.012 + level * 0.009;
        } else {
          dx = Math.sin(t * 0.5) * 0.4;
          dy = Math.sin(t * 1.2) * 0.45;
          tilt = Math.sin(t * 0.36) * 0.22;
          scale = 1.01 + Math.sin(t * 1.2) * 0.004;
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.translate(size / 2 + dx, size / 2 + dy);
      ctx.rotate((tilt * Math.PI) / 180);
      ctx.scale(scale, scale);
      ctx.translate(-size / 2, -size / 2);

      const next = portraits.get(shown);
      const previous = from ? portraits.get(from) : null;
      if (previous && next) {
        ctx.globalAlpha = 1;
        ctx.drawImage(previous, 0, 0, size, size);
        const p = mix * mix * (3 - 2 * mix);
        ctx.globalAlpha = p;
        ctx.drawImage(next, 0, 0, size, size);
        ctx.globalAlpha = 1;
      } else if (next) {
        ctx.drawImage(next, 0, 0, size, size);
      }

      if (faceState === 'speaking' && speakingPatch) {
        const open = Math.min(1, level * 1.35);
        if (open > 0.02) {
          ctx.globalAlpha = open;
          ctx.drawImage(speakingPatch, 0, 0, size, size);
          ctx.globalAlpha = 1;
        }
      }
      ctx.restore();

      const grade = ctx.createLinearGradient(0, 0, size, size);
      grade.addColorStop(0, 'rgba(0,240,255,0.10)');
      grade.addColorStop(0.45, 'rgba(0,0,0,0)');
      grade.addColorStop(1, 'rgba(255,42,109,0.08)');
      ctx.fillStyle = grade;
      ctx.fillRect(0, 0, size, size);

      const vignette = ctx.createRadialGradient(
        size / 2,
        size * 0.42,
        size * 0.08,
        size / 2,
        size / 2,
        size * 0.75,
      );
      vignette.addColorStop(0, 'rgba(3,0,8,0)');
      vignette.addColorStop(1, 'rgba(3,0,8,0.42)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, size, size);

      if (faceState === 'thinking') {
        const y = ((t * 0.5) % 1) * size;
        const scan = ctx.createLinearGradient(0, y - 2, 0, y + 2);
        scan.addColorStop(0, 'rgba(0,240,255,0)');
        scan.addColorStop(0.5, 'rgba(155,250,255,0.35)');
        scan.addColorStop(1, 'rgba(0,240,255,0)');
        ctx.fillStyle = scan;
        ctx.fillRect(0, y - 2, size, 4);
      }
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [size]);

  return (
    <span
      className={`aria-face-live ${state} emotion-${emotion} ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} />
    </span>
  );
}
