(function () {
  'use strict';
  const G = (globalThis.G = globalThis.G || {});
  const U = G.U;

  G.makeCanvas = function (w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w | 0);
    c.height = Math.max(1, h | 0);
    return c;
  };

  G.ctxOf = function (canvas) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return ctx;
  };

  // Pix: a tiny software framebuffer used to author every sprite, prop and tile before it becomes a canvas.
  class Pix {
    constructor(w, h) {
      this.w = w | 0;
      this.h = h | 0;
      this.d = new Uint32Array(this.w * this.h);
    }

    inb(x, y) {
      return x >= 0 && y >= 0 && x < this.w && y < this.h;
    }

    get(x, y) {
      return this.inb(x, y) ? this.d[y * this.w + x] : 0;
    }

    set(x, y, c) {
      x |= 0;
      y |= 0;
      if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c === 0 || c === null ? 0 : G.u32(c);
      return this;
    }

    rect(x, y, w, h, c) {
      const v = c === 0 || c === null ? 0 : G.u32(c);
      const x0 = Math.max(0, x | 0);
      const y0 = Math.max(0, y | 0);
      const x1 = Math.min(this.w, (x | 0) + (w | 0));
      const y1 = Math.min(this.h, (y | 0) + (h | 0));
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.d[j * this.w + i] = v;
      return this;
    }

    frame(x, y, w, h, c) {
      this.rect(x, y, w, 1, c).rect(x, y + h - 1, w, 1, c);
      return this.rect(x, y, 1, h, c).rect(x + w - 1, y, 1, h, c);
    }

    line(x0, y0, x1, y1, c) {
      x0 = Math.round(x0);
      y0 = Math.round(y0);
      x1 = Math.round(x1);
      y1 = Math.round(y1);
      const dx = Math.abs(x1 - x0);
      const dy = -Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx + dy;
      for (;;) {
        this.set(x0, y0, c);
        if (x0 === x1 && y0 === y1) break;
        const e2 = 2 * err;
        if (e2 >= dy) {
          err += dy;
          x0 += sx;
        }
        if (e2 <= dx) {
          err += dx;
          y0 += sy;
        }
      }
      return this;
    }

    // Filled ellipse; `c` may be a colour or a per-pixel function (x, y, nx, ny) -> colour | null.
    ell(cx, cy, rx, ry, c) {
      const fn = typeof c === 'function' ? c : null;
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const nx = (x - cx) / (rx || 1);
          const ny = (y - cy) / (ry || 1);
          if (nx * nx + ny * ny <= 1) {
            const col = fn ? fn(x, y, nx, ny) : c;
            if (col !== null && col !== undefined) this.set(x, y, col);
          }
        }
      }
      return this;
    }

    each(fn) {
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          const r = fn(x, y, this.d[y * this.w + x]);
          if (r !== undefined) this.d[y * this.w + x] = r === 0 || r === null ? 0 : G.u32(r);
        }
      }
      return this;
    }

    grid(rows, legend, ox, oy) {
      ox |= 0;
      oy |= 0;
      for (let y = 0; y < rows.length; y++) {
        const row = rows[y];
        for (let x = 0; x < row.length; x++) {
          const ch = row[x];
          if (ch === '.' || ch === ' ') continue;
          const col = legend[ch];
          if (col === undefined) throw new Error('Sprite legend is missing "' + ch + '"');
          this.set(ox + x, oy + y, col);
        }
      }
      return this;
    }

    blit(src, ox, oy, flip) {
      ox |= 0;
      oy |= 0;
      for (let y = 0; y < src.h; y++) {
        for (let x = 0; x < src.w; x++) {
          const v = src.d[y * src.w + (flip ? src.w - 1 - x : x)];
          if (v) {
            const tx = ox + x;
            const ty = oy + y;
            if (tx >= 0 && ty >= 0 && tx < this.w && ty < this.h) this.d[ty * this.w + tx] = v;
          }
        }
      }
      return this;
    }

    // One-pixel outline around the opaque silhouette. `corners` also fills diagonal neighbours.
    outline(c, corners) {
      const v = G.u32(c);
      const out = new Uint32Array(this.d);
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          if (this.d[y * this.w + x]) continue;
          let hit = this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1);
          if (!hit && corners) hit = this.get(x - 1, y - 1) || this.get(x + 1, y - 1) || this.get(x - 1, y + 1) || this.get(x + 1, y + 1);
          if (hit) out[y * this.w + x] = v;
        }
      }
      this.d = out;
      return this;
    }

    replace(from, to) {
      const a = G.u32(from);
      const b = to === 0 || to === null ? 0 : G.u32(to);
      for (let i = 0; i < this.d.length; i++) if (this.d[i] === a) this.d[i] = b;
      return this;
    }

    clone() {
      const p = new Pix(this.w, this.h);
      p.d.set(this.d);
      return p;
    }

    flipH() {
      const p = new Pix(this.w, this.h);
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.d[y * this.w + x] = this.d[y * this.w + this.w - 1 - x];
      return p;
    }

    flipV() {
      const p = new Pix(this.w, this.h);
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.d[y * this.w + x] = this.d[(this.h - 1 - y) * this.w + x];
      return p;
    }

    // Quarter-turn clockwise.
    rot90() {
      const p = new Pix(this.h, this.w);
      for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.d[x * p.w + (this.h - 1 - y)] = this.d[y * this.w + x];
      return p;
    }

    scale(n) {
      const p = new Pix(this.w * n, this.h * n);
      for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) p.d[y * p.w + x] = this.d[((y / n) | 0) * this.w + ((x / n) | 0)];
      return p;
    }

    // EPX / Scale2x: doubles the sprite while rounding off stair-steps. Used for the display typeface.
    epx() {
      const p = new Pix(this.w * 2, this.h * 2);
      for (let y = 0; y < this.h; y++) {
        for (let x = 0; x < this.w; x++) {
          const P = this.get(x, y);
          const A = this.get(x, y - 1);
          const B = this.get(x + 1, y);
          const C = this.get(x - 1, y);
          const D = this.get(x, y + 1);
          const i = y * 2 * p.w + x * 2;
          p.d[i] = C === A && C !== D && A !== B ? A : P;
          p.d[i + 1] = A === B && A !== C && B !== D ? B : P;
          p.d[i + p.w] = D === C && D !== B && C !== A ? C : P;
          p.d[i + p.w + 1] = B === D && B !== A && D !== C ? D : P;
        }
      }
      return p;
    }

    // Grow the buffer by `m` transparent pixels on every side (room for outlines and glows).
    pad(m) {
      const p = new Pix(this.w + m * 2, this.h + m * 2);
      return p.blit(this, m, m);
    }

    canvas() {
      const c = G.makeCanvas(this.w, this.h);
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(this.w, this.h);
      new Uint32Array(img.data.buffer).set(this.d);
      ctx.putImageData(img, 0, 0);
      return c;
    }
  }

  G.Pix = Pix;

  G.sprite = function (rows, legend) {
    let w = 0;
    for (const r of rows) w = Math.max(w, r.length);
    return new Pix(w, rows.length).grid(rows, legend);
  };

  const flipCache = new WeakMap();
  G.flipped = function (canvas) {
    let f = flipCache.get(canvas);
    if (!f) {
      f = G.makeCanvas(canvas.width, canvas.height);
      const ctx = f.getContext('2d');
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(canvas, 0, 0);
      flipCache.set(canvas, f);
    }
    return f;
  };

  const silCache = new WeakMap();
  // Flat single-colour copy of a sprite: hit flashes, frozen tint, shadows.
  G.silhouette = function (canvas, color) {
    let per = silCache.get(canvas);
    if (!per) silCache.set(canvas, (per = {}));
    let s = per[color];
    if (!s) {
      s = per[color] = G.makeCanvas(canvas.width, canvas.height);
      const ctx = s.getContext('2d');
      ctx.drawImage(canvas, 0, 0);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = G.hex(color);
      ctx.fillRect(0, 0, s.width, s.height);
    }
    return s;
  };

  G.blit = function (ctx, canvas, x, y, flip) {
    ctx.drawImage(flip ? G.flipped(canvas) : canvas, Math.round(x), Math.round(y));
  };

  // Dithered vertical gradient through a list of colours; used for skies and murals.
  G.ditherGradient = function (pix, x0, y0, w, h, colors) {
    const n = colors.length - 1;
    for (let y = 0; y < h; y++) {
      const t = (y / Math.max(1, h - 1)) * n;
      const i = Math.min(n - 1, Math.floor(t));
      const f = t - i;
      for (let x = 0; x < w; x++) pix.set(x0 + x, y0 + y, f > U.bayer(x0 + x, y0 + y) ? colors[i + 1] : colors[i]);
    }
    return pix;
  };

  // Soft dithered blob (shadow / glow puddle) painted straight into a Pix.
  G.ditherBlob = function (pix, cx, cy, rx, ry, color, strength) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        const d = nx * nx + ny * ny;
        if (d <= 1 && (1 - d) * (strength || 1.6) > U.bayer(x, y)) pix.set(x, y, color);
      }
    }
    return pix;
  };
})();
