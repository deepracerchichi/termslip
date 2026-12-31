"use client";

import { useEffect, useRef } from "react";

// The moving field of marks behind the sign-in card: a few summed sine waves pick
// plus, tick or cross per cell, and the pointer pushes a ripple through them.
const CELL = 15;
const SIZE = CELL * 0.62;
const COLOR = "#b8a900";
const STEP = 0.022;
const FRAME_MS = 1000 / 30;
const REACH = 220;
const EDGE = 24; // plain margin left at the top and bottom of the screen

function glyph(kind: "plus" | "tick" | "cross", scale: number) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = Math.ceil(SIZE * scale);
  const g = tile.getContext("2d")!;
  g.scale(tile.width / 10, tile.height / 10);
  g.fillStyle = g.strokeStyle = COLOR;
  g.lineWidth = 2;
  if (kind === "plus") {
    g.fill(new Path2D("M5 0L6 4L10 5L6 6L5 10L4 6L0 5L4 4Z"));
  } else {
    g.stroke(new Path2D(kind === "tick" ? "M1 5.5L4 8.5L9 2" : "M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5"));
  }
  return tile;
}

export function GlyphField({ cardId }: { cardId: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const card = document.getElementById(cardId);
    const ctx = canvas?.getContext("2d");
    if (!canvas || !card || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const [plus, tick, cross] = (["plus", "tick", "cross"] as const).map((k) => glyph(k, dpr));

    let width = 0;
    const resize = () => {
      width = canvas.clientWidth;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(canvas.clientHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const pointer = { x: -9999, y: -9999, moved: -1e9 };
    const eased = { x: -9999, y: -9999, strength: 0 };
    const move = (e: PointerEvent) => Object.assign(pointer, { x: e.clientX, y: e.clientY, moved: performance.now() });

    let t = 0;
    const draw = (now: number) => {
      const origin = canvas.getBoundingClientRect();
      const box = card.getBoundingClientRect();
      const cardTop = box.top - origin.top;
      const cardBottom = box.bottom - origin.top;
      const top = Math.min(cardTop, EDGE);
      const bottom = Math.max(cardBottom, origin.height - EDGE);
      const px = pointer.x - origin.left;
      const py = pointer.y - origin.top;
      if (eased.x < -9000 && pointer.x > -9000) Object.assign(eased, { x: px, y: py });
      eased.x += (px - eased.x) * 0.14;
      eased.y += (py - eased.y) * 0.14;
      eased.strength += ((now - pointer.moved < 450 ? 1 : 0) - eased.strength) * 0.08;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let y = Math.floor(top / CELL) * CELL + CELL / 2; y <= bottom; y += CELL) {
        if (y - SIZE / 2 < top || y + SIZE / 2 > bottom) continue;
        const beyondCard = y < cardTop || y > cardBottom;
        for (let x = CELL / 2; x < width + CELL; x += CELL) {
          // Keep a clear channel for the guide line and its markers.
          if (beyondCard && Math.abs(x - width / 2) < 22) continue;
          const v =
            0.5 +
            (Math.sin(x * 0.01 + t) +
              Math.sin(y * 0.013 + t * 0.8) +
              Math.sin((x + y) * 0.007 + t * 1.2) +
              Math.sin(Math.hypot(x - width / 2, y - top) * 0.009 - t)) / 8;
          let dx = x;
          let dy = y;
          const d = Math.hypot(x - eased.x, y - eased.y);
          if (eased.strength > 0.01 && d > 1 && d < REACH) {
            const near = 1 - d / REACH;
            const push = eased.strength * near * near * (3 - 2 * near) * (10 + 12 * Math.sin(d * 0.05 - t * 7));
            dx += ((x - eased.x) / d) * push;
            dy += ((y - eased.y) / d) * push;
          }
          ctx.drawImage(v < 0.36 ? plus : v < 0.62 ? tick : cross, dx - SIZE / 2, dy - SIZE / 2, SIZE, SIZE);
        }
      }
    };

    let frame = 0;
    let last = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (now - last < FRAME_MS) return;
      last = now;
      t += STEP;
      draw(now);
    };

    const fit = () => {
      resize();
      if (still) draw(0);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(canvas);
    watch.observe(card);
    fit();
    if (!still) {
      window.addEventListener("pointermove", move);
      frame = requestAnimationFrame(loop);
    }
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener("pointermove", move);
    };
  }, [cardId]);

  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />;
}
