"use client";

import { cn } from "@skateshop/ui/lib/utils";
import { useEffect, useRef } from "react";

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

function smooth(from: number, to: number, value: number) {
  const t = clamp((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}

export function LineCarriesColour({
  className,
  children,
  ...props
}: React.ComponentProps<"section">) {
  const rootRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (window.innerWidth < 640) return;

    const blocks = [...root.querySelectorAll<HTMLElement>("[data-block]")];
    let frame = 0;

    function update() {
      frame = 0;
      if (!root || !stage) return;
      const rect = root.getBoundingClientRect();
      const viewport = window.innerHeight;
      const rise = clamp((viewport * 0.98 - rect.top) / (viewport * 0.78));
      const climb = smooth(0.45, 1, rise);
      const isDone = climb >= 0.999;
      stage.hidden = isDone;
      if (isDone) {
        for (const block of blocks) block.style.opacity = "";
        return;
      }
      const stageRect = stage.getBoundingClientRect();
      const cut = (1 - climb) * stageRect.height;
      const soft = Math.max(48, stageRect.height * 0.12);
      root.style.setProperty("--mo-cut", `${cut.toFixed(1)}px`);
      root.style.setProperty(
        "--mo-below",
        `${(stageRect.height - cut).toFixed(1)}px`,
      );
      for (const block of blocks) {
        const top = block.getBoundingClientRect().top - stageRect.top;
        block.style.opacity = smooth(0, 1, (top - cut) / soft).toFixed(3);
      }
    }

    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    root.dataset.momentMounted = "";
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
      stage.hidden = true;
      for (const block of blocks) block.style.opacity = "";
    };
  }, []);

  return (
    <section
      ref={rootRef}
      data-moment="line-carries-colour"
      className={cn("mo-lc", className)}
      {...props}
    >
      {children}
      <div ref={stageRef} hidden aria-hidden="true" className="mo-lc__stage">
        <div className="mo-lc__cover" />
        <div className="mo-lc__line" />
      </div>
    </section>
  );
}
