"use client";

import { useEffect } from "react";

const answeredClicks = new WeakSet<Event>();
const leaveMessage = "Leave this page? Your unsaved changes will be lost.";
let dirtyGuards = 0;

export function confirmLeave() {
  return dirtyGuards === 0 || window.confirm(leaveMessage);
}

export function useLeaveGuard(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty) return;
    dirtyGuards += 1;
    let isLeaving = false;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      if (!isLeaving) event.preventDefault();
    }
    function onClick(event: MouseEvent) {
      if (event.defaultPrevented || answeredClicks.has(event)) return;
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      const link =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (!link || link.target === "_blank" || link.hasAttribute("download")) {
        return;
      }
      const url = new URL(link.href, window.location.href);
      if (
        url.origin === window.location.origin &&
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      ) {
        return;
      }
      answeredClicks.add(event);
      if (window.confirm(leaveMessage)) {
        isLeaving = true;
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      dirtyGuards -= 1;
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [isDirty]);
}
