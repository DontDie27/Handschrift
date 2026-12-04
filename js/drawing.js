// Zeichenfläche für einzelne Buchstaben (Maus, Finger, Stift mit Druck).
import { PAD, drawStroke } from './glyph.js';

export class DrawingPad {
  constructor(canvas, { getBrush, getInk, onChange }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.getBrush = getBrush;
    this.getInk = getInk;
    this.onChange = onChange;
    this.strokes = [];
    this.current = null;
    this.eraser = false;
    this.guideChar = '';
    this.showGuide = true;
    this.aspect = 1; // Breite / Höhe (Schreibschrift: breiter Kasten)
    this.drawGuides = null; // eigene Hilfslinien (Schreibschrift)

    canvas.addEventListener('pointerdown', (e) => this.#down(e));
    canvas.addEventListener('pointermove', (e) => this.#move(e));
    canvas.addEventListener('pointerup', (e) => this.#up(e));
    canvas.addEventListener('pointercancel', (e) => this.#up(e));
    new ResizeObserver(() => this.#resize()).observe(canvas);
    this.#resize();
  }

  get isEmpty() {
    return this.strokes.length === 0;
  }

  /** Seitenverhältnis und Hilfslinien umschalten (Druckschrift ↔ Schreibschrift). */
  setMode(aspect, drawGuides) {
    this.aspect = aspect;
    this.drawGuides = drawGuides;
    this.canvas.style.aspectRatio = String(aspect);
    this.strokes = [];
    this.#resize();
    this.onChange?.();
  }

  setStrokes(strokes) {
    this.strokes = strokes;
    this.render();
    this.onChange?.();
  }

  clear() {
    this.setStrokes([]);
  }

  undo() {
    this.strokes.pop();
    this.render();
    this.onChange?.();
  }

  #resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.clientWidth;
    if (!w) return;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round((w / this.aspect) * dpr);
    this.render();
  }

  #point(e) {
    const r = this.canvas.getBoundingClientRect();
    const p = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.5;
    return [((e.clientX - r.left) / r.width) * PAD.size * this.aspect, ((e.clientY - r.top) / r.height) * PAD.size, p];
  }

  #down(e) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    // Stift-Radiertaste (button 5) radiert ebenfalls
    this.erasing = this.eraser || e.button === 5 || (e.buttons & 32) !== 0;
    const pt = this.#point(e);
    if (this.erasing) {
      this.#eraseAt(pt);
      return;
    }
    this.current = { width: this.getBrush(), points: [pt] };
    this.strokes.push(this.current);
    this.render();
  }

  #move(e) {
    if (!this.current && !this.erasing) return;
    const events = e.getCoalescedEvents?.() ?? [e];
    for (const ev of events) {
      const pt = this.#point(ev);
      if (this.erasing) {
        this.#eraseAt(pt);
        continue;
      }
      const last = this.current.points.at(-1);
      if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 0.8) continue;
      this.current.points.push(pt);
    }
    if (!this.erasing) this.render();
  }

  #up() {
    if (this.current || this.erasing) {
      this.current = null;
      this.erasing = false;
      this.onChange?.();
    }
  }

  #eraseAt([x, y]) {
    const before = this.strokes.length;
    this.strokes = this.strokes.filter(
      (s) => !s.points.some(([px, py]) => Math.hypot(px - x, py - y) < 10 + s.width / 2)
    );
    if (this.strokes.length !== before) this.render();
  }

  render() {
    const { ctx, canvas } = this;
    const k = canvas.width / (PAD.size * this.aspect);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    const S = PAD.size;
    const css = getComputedStyle(canvas);
    const guide = css.getPropertyValue('--guide').trim() || '#9aa7b8';
    const base = css.getPropertyValue('--baseline').trim() || '#3b82f6';

    if (this.drawGuides) {
      this.drawGuides(ctx, { guide, base });
      ctx.strokeStyle = this.getInk();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const s of this.strokes) drawStroke(ctx, s, 1);
      return;
    }

    // Hilfslinien
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = guide;
    const W = S * this.aspect;
    for (const f of [PAD.ascender, PAD.xheight, PAD.descender]) {
      ctx.beginPath(); ctx.moveTo(0, f * S); ctx.lineTo(W, f * S); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.lineWidth = 2;
    ctx.strokeStyle = base;
    ctx.beginPath(); ctx.moveTo(0, PAD.baseline * S); ctx.lineTo(W, PAD.baseline * S); ctx.stroke();

    // Blasses Vorlage-Zeichen zur Orientierung
    if (this.showGuide && this.guideChar) {
      ctx.fillStyle = guide;
      ctx.globalAlpha = 0.28;
      ctx.font = `${((PAD.baseline - PAD.xheight) * S) / 0.5}px Georgia, "Times New Roman", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(this.guideChar, W / 2, PAD.baseline * S);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = this.getInk();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of this.strokes) drawStroke(ctx, s, 1);
  }
}
