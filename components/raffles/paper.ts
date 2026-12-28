/**
 * Papel picado: el festejo de las rifas (ganar, o que se confirme tu número).
 * Una sola ráfaga corta, con los colores de la tienda, dibujada en un lienzo que
 * se borra solo. No tapa toques y no corre con movimiento reducido.
 */
export function launchPaper({ dark = false, amount = 90 }: { /** Sobre fondo negro el papel es blanco */ dark?: boolean; amount?: number } = {}) {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = w * scale;
  canvas.height = h * scale;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.dataset.paper = '';
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:140';
  document.body.appendChild(canvas);
  ctx.scale(scale, scale);

  const colors = dark ? ['#ffffff', '#0071e3', '#a1a1a6'] : ['#1d1d1f', '#0071e3', '#c7c7cc'];
  const pieces = Array.from({ length: amount }, (_, i) => {
    // Sale de los dos costados, hacia arriba y al centro
    const left = i % 2 === 0;
    const angle = (left ? -1 : -2.14) + (Math.random() - 0.5) * 0.7;
    const speed = Math.min(h, 900) * (0.95 + Math.random() * 0.75);
    return {
      x: left ? -10 : w + 10, y: h * 0.62, vx: Math.cos(angle) * speed * 0.62, vy: Math.sin(angle) * speed,
      size: 6 + Math.random() * 7, turn: Math.random() * Math.PI, spin: (Math.random() - 0.5) * 12, flip: Math.random() * Math.PI, color: colors[i % colors.length],
    };
  });

  const TOTAL = 2600;
  let start = 0;
  let last = 0;
  const frame = (t: number) => {
    if (!start) start = last = t;
    const dt = Math.min(0.032, (t - last) / 1000);
    last = t;
    const age = t - start;
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = age > TOTAL - 500 ? Math.max(0, (TOTAL - age) / 500) : 1;
    for (const p of pieces) {
      p.vx *= 1 - 1.5 * dt;
      p.vy = p.vy * (1 - 1.2 * dt) + 1150 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.turn += p.spin * dt;
      p.flip += 7 * dt;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.turn);
      ctx.scale(1, Math.cos(p.flip));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.restore();
    }
    if (age < TOTAL) requestAnimationFrame(frame);
    else canvas.remove();
  };
  requestAnimationFrame(frame);
}
