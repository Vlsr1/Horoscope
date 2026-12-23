import React, { useEffect, useRef, useState } from "react";
import { moonPhase } from "./moon-phase.mjs";

const copy = {
  ru: { label: "Звёздное небо" },
  en: { label: "Starry sky" },
};

// A quiet canvas behind the wheel: slow twinkle and a shooting star once in a while.
// Reduced motion gets one still frame; the tab hidden in the background stops drawing.
export default function Starfield({ language }) {
  const canvas = useRef(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element.getContext("2d");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const width = element.width = element.offsetWidth * devicePixelRatio;
    const height = element.height = element.offsetHeight * devicePixelRatio;
    const stars = Array.from({ length: 140 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.9,
      r: (0.4 + Math.random() * 1.2) * devicePixelRatio,
      phase: Math.random() * Math.PI * 2,
      speed: 0.4 + Math.random() * 1.2,
    }));
    let meteor = null;
    let nextMeteorAt = 0;
    let raf = 0;
    let last = performance.now();

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      context.clearRect(0, 0, width, height);
      for (const star of stars) {
        star.phase += star.speed * dt;
        const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(star.phase));
        context.globalAlpha = alpha;
        context.fillStyle = "#e8dcf4";
        context.beginPath();
        context.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        context.fill();
      }
      if (!meteor && now > nextMeteorAt) {
        meteor = { x: Math.random() * width * 0.8, y: Math.random() * height * 0.3, life: 1 };
        nextMeteorAt = now + 6000 + Math.random() * 8000;
      }
      if (meteor) {
        meteor.life -= dt * 1.4;
        meteor.x += 260 * devicePixelRatio * dt;
        meteor.y += 120 * devicePixelRatio * dt;
        context.globalAlpha = Math.max(0, meteor.life) * 0.7;
        context.strokeStyle = "#eed1a1";
        context.lineWidth = devicePixelRatio;
        context.beginPath();
        context.moveTo(meteor.x - 90 * devicePixelRatio, meteor.y - 40 * devicePixelRatio);
        context.lineTo(meteor.x, meteor.y);
        context.stroke();
        if (meteor.life <= 0) {
          meteor = null;
        }
      }
      context.globalAlpha = 1;
      if (!reduced) {
        raf = requestAnimationFrame(frame);
      }
    }

    if (reduced) {
      frame(performance.now());
      return undefined;
    }
    raf = requestAnimationFrame(frame);
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <canvas ref={canvas} className="starfield" aria-hidden="true" role="presentation" title={copy[language].label} data-moon={moonPhase(new Date()).phase} />
  );
}
