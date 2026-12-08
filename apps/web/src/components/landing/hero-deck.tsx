import { cn } from "@skateshop/ui/lib/utils";

const boltRows = [78, 96, 304, 322];

export function HeroDeck({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("relative grid place-items-center", className)}
    >
      <div className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,var(--card)_0%,var(--card)_55%,transparent_100%)] dark:bg-[radial-gradient(closest-side,rgb(255_255_255/6%)_0%,rgb(255_255_255/3%)_55%,transparent_100%)]" />
      <div className="absolute top-1/2 left-1/2 size-3/5 -translate-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(0_0_0/6%),transparent)] dark:hidden" />
      <svg
        viewBox="0 0 120 400"
        className="relative h-full w-auto rotate-[-14deg] drop-shadow-[4px_6px_10px_rgb(0_0_0/16%)] dark:drop-shadow-[0_0_24px_rgb(255_255_255/8%)]"
      >
        <defs>
          <linearGradient id="hero-deck-sheen" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="white" stopOpacity="0" />
            <stop offset="0.18" stopColor="white" stopOpacity="0.07" />
            <stop offset="0.4" stopColor="white" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M60 4C88 4 112 22 112 58V342C112 378 88 396 60 396C32 396 8 378 8 342V58C8 22 32 4 60 4Z"
          className="fill-foreground"
        />
        <path
          d="M60 4C88 4 112 22 112 58V342C112 378 88 396 60 396C32 396 8 378 8 342V58C8 22 32 4 60 4Z"
          fill="url(#hero-deck-sheen)"
        />
        <path
          d="M14 60H106M14 340H106"
          className="stroke-background"
          strokeOpacity="0.12"
          strokeWidth="1"
        />
        {boltRows.map((y) => (
          <g key={y} className="fill-background" fillOpacity="0.22">
            <circle cx="46" cy={y} r="2.6" />
            <circle cx="74" cy={y} r="2.6" />
          </g>
        ))}
      </svg>
    </div>
  );
}
