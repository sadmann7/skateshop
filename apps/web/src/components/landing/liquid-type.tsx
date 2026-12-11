"use client";

import { useEffect, useId, useRef } from "react";

const maxEnergy = 44;

export function LiquidType({ children, ...props }: React.ComponentProps<"h2">) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const turbulenceRef = useRef<SVGFETurbulenceElement>(null);
  const displacementRef = useRef<SVGFEDisplacementMapElement>(null);
  const filterId = `liquid-type-${useId().replaceAll(":", "")}`;

  useEffect(() => {
    const heading = headingRef.current;
    const turbulence = turbulenceRef.current;
    const displacement = displacementRef.current;
    if (!heading || !turbulence || !displacement) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      return;
    }

    let energy = 0;
    let frame = 0;
    let isFiltered = false;
    let last: { x: number; y: number } | null = null;
    let position = 0.5;

    function tick(now: number) {
      frame = 0;
      if (!heading || !turbulence || !displacement) return;
      energy *= 0.93;
      if (energy < 0.6) {
        energy = 0;
        heading.style.filter = "";
        isFiltered = false;
        return;
      }
      displacement.setAttribute("scale", energy.toFixed(1));
      const x = 0.006 + (position - 0.5) * 0.002;
      const y = 0.013 + Math.sin(now / 700) * 0.003;
      turbulence.setAttribute(
        "baseFrequency",
        `${x.toFixed(4)} ${y.toFixed(4)}`,
      );
      if (!isFiltered) {
        heading.style.filter = `url(#${filterId})`;
        isFiltered = true;
      }
      frame = requestAnimationFrame(tick);
    }

    function onPointerMove(event: PointerEvent) {
      if (!heading) return;
      const rect = heading.getBoundingClientRect();
      position = Math.min(
        1,
        Math.max(0, (event.clientX - rect.left) / rect.width),
      );
      if (last) {
        const speed = Math.hypot(
          event.clientX - last.x,
          event.clientY - last.y,
        );
        energy = Math.min(maxEnergy, energy + Math.min(9, speed * 0.3) * 0.8);
      }
      last = { x: event.clientX, y: event.clientY };
      if (!frame) frame = requestAnimationFrame(tick);
    }

    function onPointerLeave() {
      last = null;
    }

    heading.dataset.momentMounted = "";
    heading.addEventListener("pointermove", onPointerMove, { passive: true });
    heading.addEventListener("pointerleave", onPointerLeave);
    return () => {
      heading.removeEventListener("pointermove", onPointerMove);
      heading.removeEventListener("pointerleave", onPointerLeave);
      if (frame) cancelAnimationFrame(frame);
      heading.style.filter = "";
    };
  }, [filterId]);

  return (
    <>
      <h2 ref={headingRef} data-moment="liquid-type" {...props}>
        {children}
      </h2>
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        className="pointer-events-none absolute"
      >
        <filter
          id={filterId}
          x="-5%"
          y="-20%"
          width="110%"
          height="140%"
          colorInterpolationFilters="sRGB"
        >
          <feTurbulence
            ref={turbulenceRef}
            type="fractalNoise"
            baseFrequency="0.006 0.013"
            numOctaves="1"
            seed="7"
            result="noise"
          />
          <feDisplacementMap
            ref={displacementRef}
            in="SourceGraphic"
            in2="noise"
            scale="0"
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </filter>
      </svg>
    </>
  );
}
