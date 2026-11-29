import { useEffect, useRef } from 'react';

/** Deep-space backdrop: drifting starfield, living nebula, planet limb. */
export function Cosmos() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    let raf = 0;

    type Star = { x: number; y: number; r: number; a: number; ph: number; sp: number; drift: number };
    let stars: Star[] = [];

    const build = () => {
      stars = Array.from({ length: 190 }, () => ({
        x: Math.random(),
        y: Math.random(),
        r: 0.25 + Math.random() * 1.35,
        a: 0.18 + Math.random() * 0.65,
        ph: Math.random() * Math.PI * 2,
        sp: 0.4 + Math.random() * 1.6,
        drift: 0.0000008 + Math.random() * 0.0000022,
      }));
    };

    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    build();
    const onResize = () => {
      resize();
      build();
    };
    window.addEventListener('resize', onResize);

    let last = performance.now();
    const draw = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      ctx.clearRect(0, 0, w, h);
      for (const st of stars) {
        st.y += st.drift * dt;
        if (st.y > 1.02) st.y -= 1.04;
        const tw = 0.55 + 0.45 * Math.sin(now * 0.0006 * st.sp + st.ph);
        ctx.beginPath();
        ctx.fillStyle = `rgba(214,232,255,${(st.a * tw).toFixed(3)})`;
        ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  return (
    <div className="cosmos" aria-hidden="true">
      <div className="nebula a" />
      <div className="nebula b" />
      <div className="nebula c" />
      <canvas ref={ref} className="stars" />
      <div className="planet" />
      <div className="grid-floor" />
      <div className="horizon" />
      <div className="vignette" />
    </div>
  );
}
