"use client";

import * as React from "react";

function subscribe() {
  return () => {};
}

export function BeforePaintScript({ code }: { code: string }) {
  // React never runs a script it creates on the client, so it only goes in
  // server HTML.
  const isServerHtml = React.useSyncExternalStore(
    subscribe,
    () => false,
    () => true,
  );
  if (!isServerHtml) return null;
  return <script dangerouslySetInnerHTML={{ __html: code }} />;
}
