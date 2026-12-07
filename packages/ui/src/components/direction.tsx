"use client";

import * as React from "react";

type TextDirection = "ltr" | "rtl";

const DirectionContext = React.createContext<TextDirection | undefined>(
  undefined,
);

function DirectionProvider({
  direction,
  children,
}: {
  direction: TextDirection;
  children?: React.ReactNode;
}) {
  return <DirectionContext value={direction}>{children}</DirectionContext>;
}

function useDirection() {
  return React.useContext(DirectionContext);
}

export { DirectionProvider, type TextDirection, useDirection };
