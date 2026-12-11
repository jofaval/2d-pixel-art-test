(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;

  // ---------------------------------------------------------------- lightmap
  // The scene is drawn at full brightness, then multiplied by this map: ambient colour plus dithered light stamps.
  const light = (G.light = {
    canvas: null,
    ctx: null,
    on: false,
    begin(amb) {
      if (!light.canvas) {
        light.canvas = G.makeCanvas(G.W, G.H);
        light.ctx = light.canvas.getContext('2d');
      }
      light.on = amb[0] < 250 || amb[1] < 250 || amb[2] < 250;
      if (!light.on) return;
      const c = light.ctx;
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      c.fillStyle = 'rgb(' + amb[0] + ',' + amb[1] + ',' + amb[2] + ')';
      c.fillRect(0, 0, G.W, G.H);
      c.globalCompositeOperation = 'lighter';
    },
    // Screen-space position; radius snaps to 8 px steps so the stamps stay cached.
    add(sx, sy, r, color, alpha) {
      if (!light.on) return;
      const R = U.clamp(Math.round(r / 8) * 8, 8, 176);
      if (sx < -R || sy < -R || sx > G.W + R || sy > G.H + R) return;
      const c = light.ctx;
      c.globalAlpha = alpha === undefined ? 1 : U.clamp(alpha, 0, 1);
      c.drawImage(G.lightStamp(R, G.LIGHTS[color] || G.LIGHTS.lamp), Math.round(sx - R), Math.round(sy - R));
    },
    end(main) {
      if (!light.on) return;
      main.globalCompositeOperation = 'multiply';
      main.drawImage(light.canvas, 0, 0);
      main.globalCompositeOperation = 'source-over';
    },
  });

  // ---------------------------------------------------------------- particles
  const parts = [];
  const fx = (G.fx = {
    parts,
    clear() {
      parts.length = 0;
    },
    // o: x,y,vx,vy,g(ravity),drag,life,size,cols[],layer('air'|'ground'|'glow'),light{r,c,a},z
    spawn(o) {
      if (parts.length > 700) return null;
      const p = {
        kind: 0, x: o.x, y: o.y, vx: o.vx || 0, vy: o.vy || 0, g: o.g || 0, drag: o.drag === undefined ? 1 : o.drag,
        life: o.life || 0.5, max: o.life || 0.5, size: o.size || 1, cols: o.cols || ['wh0'], layer: o.layer || 'air', light: o.light || null,
        shrink: o.shrink || 0,
      };
      parts.push(p);
      return p;
    },
    burst(x, y, n, o) {
      for (let i = 0; i < n; i++) {
        const a = o.angle !== undefined ? o.angle + (Math.random() - 0.5) * (o.spread || 0) : Math.random() * U.TAU;
        const sp = U.rrange(o.smin || 10, o.smax || 60);
        fx.spawn(Object.assign({}, o, {
          x: x + (Math.random() - 0.5) * (o.jitter || 0),
          y: y + (Math.random() - 0.5) * (o.jitter || 0),
          vx: Math.cos(a) * sp + (o.vx || 0),
          vy: Math.sin(a) * sp * (o.flat || 1) + (o.vy || 0),
          life: U.rrange((o.life || 0.4) * 0.6, (o.life || 0.4) * 1.2),
        }));
      }
    },
    anim(frames, x, y, o) {
      o = o || {};
      const p = { kind: 1, frames, x, y, vx: o.vx || 0, vy: o.vy || 0, g: 0, drag: 1, life: frames.length / (o.fps || 14), max: frames.length / (o.fps || 14), layer: o.layer || 'air', flip: !!o.flip, light: o.light || null };
      parts.push(p);
      return p;
    },
    // Expanding pixel ring (shockwaves, ripples, the Dawn glyph).
    ring(x, y, o) {
      const p = { kind: 2, x, y, r: o.r0 || 2, r1: o.r1 || 30, life: o.life || 0.4, max: o.life || 0.4, cols: o.cols || ['wh0'], layer: o.layer || 'air', flat: o.flat || 1, thick: o.thick || 1, vx: 0, vy: 0, g: 0, drag: 1, light: o.light || null };
      parts.push(p);
      return p;
    },
    text(x, y, str, color) {
      parts.push({ kind: 3, x, y, vx: 0, vy: -22, g: 0, drag: 0.92, life: 0.9, max: 0.9, str, color: color || 'au3', layer: 'glow', light: null });
    },
    update() {
      const dt = G.DT;
      let n = 0;
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        p.vy += p.g * dt;
        if (p.drag !== 1) {
          p.vx *= p.drag;
          p.vy *= p.drag;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        parts[n++] = p;
      }
      parts.length = n;
    },
    draw(ctx, layer) {
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (p.layer !== layer) continue;
        const t = 1 - p.life / p.max;
        if (p.kind === 0) {
          ctx.fillStyle = G.hex(p.cols[Math.min(p.cols.length - 1, (t * p.cols.length) | 0)]);
          const s = p.shrink ? Math.max(1, Math.round(p.size * (1 - t * p.shrink))) : p.size;
          ctx.fillRect(Math.round(p.x - (s >> 1)), Math.round(p.y - (s >> 1)), s, s);
        } else if (p.kind === 1) {
          const f = p.frames[Math.min(p.frames.length - 1, (t * p.frames.length) | 0)];
          G.blit(ctx, f, p.x - (f.width >> 1), p.y - (f.height >> 1), p.flip);
        } else if (p.kind === 2) {
          const r = p.r + (p.r1 - p.r) * U.easeOut(t);
          ctx.fillStyle = G.hex(p.cols[Math.min(p.cols.length - 1, (t * p.cols.length) | 0)]);
          fx.circle(ctx, p.x, p.y, r, p.flat, p.thick);
        } else if (p.kind === 3) {
          G.text(ctx, p.str, p.x, p.y, { align: 'center', color: p.color, outline: 'ink', alpha: Math.min(1, p.life * 3) });
        }
      }
    },
    circle(ctx, cx, cy, r, flat, thick) {
      const steps = Math.max(12, Math.round(r * 5));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * U.TAU;
        ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * (flat || 1)), thick || 1, thick || 1);
      }
    },
    light(L, cx, cy) {
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (!p.light) continue;
        L.add(p.x - cx, p.y - cy, p.light.r, p.light.c, (p.light.a === undefined ? 1 : p.light.a) * Math.min(1, (p.life / p.max) * 2));
      }
    },

    // ---- named effects used all over the game
    dust(x, y, n) {
      fx.burst(x, y, n || 4, { smin: 6, smax: 22, life: 0.35, cols: ['sa5', 'sa4', 'sa3'], flat: 0.5, vy: -6, layer: 'ground' });
    },
    sparks(x, y, n, cols) {
      fx.burst(x, y, n || 6, { smin: 30, smax: 90, life: 0.3, cols: cols || ['wh0', 'au4', 'au3', 're3'], drag: 0.9, layer: 'glow' });
    },
    embers(x, y, n) {
      fx.burst(x, y, n || 5, { smin: 4, smax: 26, life: 0.7, cols: ['au4', 're4', 're3', 're1'], vy: -24, g: -20, layer: 'glow', jitter: 4 });
    },
    frost(x, y, n) {
      fx.burst(x, y, n || 6, { smin: 10, smax: 50, life: 0.5, cols: ['wh0', 'bl5', 'bl4', 'bl3'], drag: 0.92, layer: 'glow', jitter: 4 });
    },
    gloam(x, y, n) {
      fx.burst(x, y, n || 8, { smin: 8, smax: 46, life: 0.6, cols: ['vi5', 'vi4', 'vi3', 'vi1'], vy: -14, drag: 0.94, layer: 'glow', jitter: 5 });
    },
    leaves(x, y, n) {
      fx.burst(x, y, n || 6, { smin: 14, smax: 54, life: 0.55, cols: ['gr5', 'gr4', 'gr3', 'gr2'], g: 90, vy: -30, layer: 'air', jitter: 6 });
    },
    shards(x, y, n, cols) {
      fx.burst(x, y, n || 7, { smin: 24, smax: 80, life: 0.5, cols: cols || ['br5', 'br4', 'br3'], g: 220, vy: -50, size: 2, layer: 'air' });
    },
    sparkle(x, y, n, cols) {
      fx.burst(x, y, n || 5, { smin: 4, smax: 22, life: 0.6, cols: cols || ['wh0', 'au4', 'au3'], vy: -10, layer: 'glow', jitter: 8 });
    },
    splash(x, y) {
      fx.burst(x, y, 8, { smin: 20, smax: 60, life: 0.4, cols: ['wh0', 'wa5', 'wa4'], g: 240, vy: -60, layer: 'air' });
      fx.ring(x, y, { r0: 2, r1: 12, life: 0.45, cols: ['wa5', 'wa4', 'wa3'], flat: 0.5, layer: 'ground' });
    },
  });
})();
