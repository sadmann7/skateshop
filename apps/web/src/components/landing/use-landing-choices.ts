"use client";

import * as React from "react";

import {
  defaultLandingBaseColor,
  type LandingChoices,
  landingChoicesKey,
  parseLandingChoices,
} from "@/lib/landing-choices";

import { goodsPresets } from "./goods";

const defaultChoices: LandingChoices = {
  name: "",
  baseColor: defaultLandingBaseColor,
  goodsId: goodsPresets[0].id,
};

const listeners = new Set<() => void>();
let choices: LandingChoices | null = null;

function readSavedChoices() {
  try {
    return window.sessionStorage.getItem(landingChoicesKey);
  } catch {
    return null;
  }
}

function getChoices() {
  choices ??= {
    ...defaultChoices,
    ...parseLandingChoices(
      readSavedChoices(),
      goodsPresets.map((preset) => preset.id),
    ),
  };
  return choices;
}

function getServerChoices() {
  return defaultChoices;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function updateLandingChoices(changes: Partial<LandingChoices>) {
  choices = { ...getChoices(), ...changes };
  try {
    window.sessionStorage.setItem(landingChoicesKey, JSON.stringify(choices));
  } catch {
    // With storage blocked, the choices last until the next full page load.
  }
  for (const listener of listeners) listener();
}

export function useLandingChoices() {
  return React.useSyncExternalStore(subscribe, getChoices, getServerChoices);
}
