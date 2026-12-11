"use client";

import { useEffect, useRef, useState } from "react";

interface DelayedFlagOptions {
  delay: number;
  minDuration?: number;
}

export function useDelayedFlag(
  isActive: boolean,
  { delay, minDuration = 0 }: DelayedFlagOptions,
) {
  const [isShown, setIsShown] = useState(false);
  const shownAt = useRef(0);

  useEffect(() => {
    if (isActive === isShown) return;
    const wait = isActive
      ? delay
      : Math.max(0, shownAt.current + minDuration - performance.now());
    const timer = window.setTimeout(() => {
      if (isActive) shownAt.current = performance.now();
      setIsShown(isActive);
    }, wait);
    return () => window.clearTimeout(timer);
  }, [isActive, isShown, delay, minDuration]);

  return isShown;
}
