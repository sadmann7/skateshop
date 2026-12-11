import type { Page } from "@playwright/test";

import http from "node:http";

const streamSwapMarker = Buffer.from('<div hidden id="S:');

export interface BoxMetrics {
  x: number;
  y: number;
  width: number;
  height: number;
  bottom: number;
  right: number;
  borderRadius: string;
}

export interface ClsSummary {
  score: number;
  rawScore: number;
  entryCount: number;
}

export interface HoldHandle {
  shellFlushed: Promise<void>;
  release: () => void;
}

export interface StreamHoldProxy {
  port: number;
  url: (path: string) => string;
  holdNextDocument: () => HoldHandle;
  close: () => Promise<void>;
}

interface PendingHold {
  resolveShell: () => void;
  releasePromise: Promise<void>;
  release: () => void;
}

export async function createStreamHoldProxy(
  upstreamPort: number,
): Promise<StreamHoldProxy> {
  let pendingHold: PendingHold | null = null;

  const server = http.createServer((req, res) => {
    const reqUrl = req.url ?? "/";
    const accept = req.headers.accept ?? "";
    const isDocument =
      req.method === "GET" &&
      accept.includes("text/html") &&
      !reqUrl.startsWith("/_next/") &&
      !req.headers.rsc;

    const hold = isDocument && pendingHold ? pendingHold : null;
    if (hold) pendingHold = null;

    const upstreamHeaders: http.OutgoingHttpHeaders = {
      ...req.headers,
      host: `localhost:${upstreamPort}`,
    };
    if (hold) {
      upstreamHeaders["accept-encoding"] = "identity";
    }

    const upstreamReq = http.request(
      {
        hostname: "127.0.0.1",
        port: upstreamPort,
        method: req.method,
        path: reqUrl,
        headers: upstreamHeaders,
      },
      (upstreamRes) => {
        const statusCode = upstreamRes.statusCode ?? 200;
        const headers: http.OutgoingHttpHeaders = { ...upstreamRes.headers };
        if (headers.location && typeof headers.location === "string") {
          headers.location = headers.location.replace(
            `localhost:${upstreamPort}`,
            `localhost:${proxyPort}`,
          );
        }

        if (!hold || statusCode < 200 || statusCode >= 300) {
          if (hold) {
            if (statusCode >= 300 && statusCode < 400) {
              pendingHold = hold;
            } else {
              hold.resolveShell();
            }
          }
          res.writeHead(statusCode, headers);
          upstreamRes.pipe(res);
          return;
        }

        delete headers["content-length"];
        headers["transfer-encoding"] = "chunked";
        headers["cache-control"] = "no-store";
        res.writeHead(statusCode, headers);
        res.flushHeaders();

        let shellSent = false;
        let released = false;
        let prefix = Buffer.alloc(0);
        const tail: Buffer[] = [];
        let upstreamEnded = false;

        function flushTail() {
          if (res.writableEnded || res.destroyed) return;
          for (const chunk of tail) {
            res.write(chunk);
          }
          tail.length = 0;
          if (upstreamEnded) {
            res.end();
          }
        }

        void hold.releasePromise.then(() => {
          released = true;
          if (shellSent) {
            flushTail();
          }
        });

        upstreamRes.on("data", (chunk: Buffer) => {
          if (res.destroyed) return;
          if (!shellSent) {
            prefix = Buffer.concat([prefix, chunk]);
            const markerIndex = prefix.indexOf(streamSwapMarker);
            if (markerIndex !== -1) {
              shellSent = true;
              res.write(prefix.subarray(0, markerIndex));
              tail.push(prefix.subarray(markerIndex));
              prefix = Buffer.alloc(0);
              hold.resolveShell();
              if (released) flushTail();
            }
          } else if (released) {
            res.write(chunk);
          } else {
            tail.push(chunk);
          }
        });

        upstreamRes.on("end", () => {
          upstreamEnded = true;
          if (!shellSent) {
            shellSent = true;
            if (prefix.length > 0 && !res.destroyed) {
              res.write(prefix);
            }
            prefix = Buffer.alloc(0);
            hold.resolveShell();
            if (!res.writableEnded && !res.destroyed) res.end();
            return;
          }
          if (released) {
            flushTail();
          }
        });

        upstreamRes.on("error", () => {
          hold.resolveShell();
          if (!res.writableEnded && !res.destroyed) res.end();
        });
      },
    );

    upstreamReq.on("error", () => {
      if (hold) hold.resolveShell();
      if (!res.headersSent) {
        res.writeHead(502);
      }
      if (!res.writableEnded) res.end();
    });

    req.pipe(upstreamReq);
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Could not bind stream hold proxy.");
  }
  const proxyPort = address.port;

  return {
    port: proxyPort,
    url(path: string) {
      return `http://localhost:${proxyPort}${path}`;
    },
    holdNextDocument(): HoldHandle {
      let resolveShell!: () => void;
      let release!: () => void;
      const shellFlushed = new Promise<void>((resolve) => {
        resolveShell = resolve;
      });
      const releasePromise = new Promise<void>((resolve) => {
        release = resolve;
      });
      pendingHold = { resolveShell, releasePromise, release };
      return { shellFlushed, release };
    },
    close() {
      return new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
    },
  };
}

export async function installClsObserver(page: Page) {
  await page.addInitScript(() => {
    const entries: { value: number; hadRecentInput: boolean }[] = [];
    Object.assign(window, { __clsEntries: entries, __clsMark: 0 });
    try {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & {
            value: number;
            hadRecentInput: boolean;
          };
          entries.push({
            value: shift.value,
            hadRecentInput: shift.hadRecentInput,
          });
        }
      });
      observer.observe({ type: "layout-shift", buffered: true });
    } catch {
      // Layout instability observer unavailable.
    }
  });
}

export async function resetCls(page: Page) {
  await page.evaluate(() => {
    const win = window as unknown as {
      __clsEntries?: unknown[];
      __clsMark?: number;
    };
    win.__clsMark = win.__clsEntries?.length ?? 0;
  });
}

export async function readCls(page: Page): Promise<ClsSummary> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
  return page.evaluate(() => {
    const win = window as unknown as {
      __clsEntries?: { value: number; hadRecentInput: boolean }[];
      __clsMark?: number;
    };
    const entries = (win.__clsEntries ?? []).slice(win.__clsMark ?? 0);
    let score = 0;
    let rawScore = 0;
    for (const entry of entries) {
      rawScore += entry.value;
      if (!entry.hadRecentInput) score += entry.value;
    }
    return {
      score: Math.round(score * 10_000) / 10_000,
      rawScore: Math.round(rawScore * 10_000) / 10_000,
      entryCount: entries.length,
    };
  });
}

export async function waitForLayoutStable(page: Page) {
  await page.evaluate(async () => {
    const links = Array.from(
      document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'),
    );
    await Promise.all(
      links.map((link) => {
        if (link.sheet) return Promise.resolve();
        return new Promise<void>((resolve) => {
          link.addEventListener("load", () => resolve(), { once: true });
          link.addEventListener("error", () => resolve(), { once: true });
          setTimeout(resolve, 3000);
        });
      }),
    );
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

export async function measureBox(
  page: Page,
  selector: string,
): Promise<BoxMetrics | null> {
  return page.evaluate((sel) => {
    const element = document.querySelector(sel);
    if (!element) return null;
    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    return {
      x: Math.round(rect.x * 10) / 10,
      y: Math.round(rect.y * 10) / 10,
      width: Math.round(rect.width * 10) / 10,
      height: Math.round(rect.height * 10) / 10,
      bottom: Math.round(rect.bottom * 10) / 10,
      right: Math.round(rect.right * 10) / 10,
      borderRadius: style.borderRadius,
    };
  }, selector);
}

export async function measureBoxes(
  page: Page,
  selectors: Record<string, string>,
): Promise<Record<string, BoxMetrics | null>> {
  const entries = await Promise.all(
    Object.entries(selectors).map(async ([key, selector]) => [
      key,
      await measureBox(page, selector),
    ]),
  );
  return Object.fromEntries(entries);
}

export function diffBox(
  before: BoxMetrics | null,
  after: BoxMetrics | null,
): { dx: number; dy: number; dw: number; dh: number } | null {
  if (!before || !after) return null;
  return {
    dx: Math.round((after.x - before.x) * 10) / 10,
    dy: Math.round((after.y - before.y) * 10) / 10,
    dw: Math.round((after.width - before.width) * 10) / 10,
    dh: Math.round((after.height - before.height) * 10) / 10,
  };
}
