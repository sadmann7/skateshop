"use client";

import type * as React from "react";

import { useLayoutEffect, useRef } from "react";

function Main({ id, ...props }: React.ComponentProps<"main">) {
  const ref = useRef<HTMLElement>(null);

  // Next keeps a route mounted but hidden after navigation, so a hidden page drops its landmark and id.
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

  return <main data-slot="main" ref={ref} id={id} {...props} />;
}

export { Main };
