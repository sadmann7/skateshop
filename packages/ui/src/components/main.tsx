"use client";

import type * as React from "react";

import { useLayoutEffect, useRef } from "react";

function Main({ id, ...props }: React.ComponentProps<"main">) {
  const ref = useRef<HTMLElement>(null);

  // Next keeps a route mounted but hidden after navigation, and effects run only while it shows, so the client sets the id here and never in render.
  useLayoutEffect(() => {
    const main = ref.current;
    if (!main) return;
    main.hidden = false;
    if (id) main.id = id;
    return () => {
      main.hidden = true;
      main.removeAttribute("id");
    };
  }, [id]);

  return (
    <main
      data-slot="main"
      ref={ref}
      id={typeof window === "undefined" ? id : undefined}
      suppressHydrationWarning
      {...props}
    />
  );
}

export { Main };
