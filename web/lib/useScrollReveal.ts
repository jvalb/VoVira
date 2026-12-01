"use client";

import { CSSProperties, useEffect } from "react";

export function cssVar(vars: Record<`--${string}`, string | number>): CSSProperties {
  return vars as unknown as CSSProperties;
}

/**
 * Observa elementos com `[data-reveal]` e adiciona `.is-visible` ao entrarem na viewport.
 * Respeita `prefers-reduced-motion: reduce` e ambientes sem IntersectionObserver.
 */
export function useScrollReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    if (els.length === 0) return;

    const reduzido =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduzido || typeof IntersectionObserver === "undefined") {
      for (const el of els) {
        el.classList.add("is-visible");
      }
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const target = entry.target as HTMLElement;
          target.classList.add("is-visible");
          observer.unobserve(target);

          const onEnd = (ev: TransitionEvent) => {
            if (ev.target !== target || ev.propertyName !== "transform") return;
            target.style.setProperty("--reveal-delay", "0ms");
            target.removeEventListener("transitionend", onEnd);
          };
          target.addEventListener("transitionend", onEnd);
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -40px 0px" },
    );

    for (const el of els) {
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
    };
  }, []);
}
