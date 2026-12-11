"use client";

import { useEffect, useRef, useState } from "react";

interface DelayedFlagOptions {
  delay: number;
  minDuration?: number;
  isHeld?: boolean;
}

export function useDelayedFlag(
  isActive: boolean,
  { delay, minDuration = 0, isHeld = false }: DelayedFlagOptions,
) {
  const [isShown, setIsShown] = useState(false);
  const shownAt = useRef(0);

  const isWanted = isActive || (isShown && isHeld);

  useEffect(() => {
    if (isWanted === isShown) return;
    const wait = isWanted
      ? delay
      : Math.max(0, shownAt.current + minDuration - performance.now());
    const timer = window.setTimeout(() => {
      if (isWanted) shownAt.current = performance.now();
      setIsShown(isWanted);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [isWanted, isShown, delay, minDuration]);

  return isShown;
}
