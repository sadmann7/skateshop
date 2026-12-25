"use client";

import * as React from "react";

function subscribe() {
  return () => {};
}

export function BeforePaintScript({ code }: { code: string }) {
  const isServerHtml = React.useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  );
  if (!isServerHtml) return null;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
