"use client";

import { cn } from "@skateshop/ui/lib/utils";
import { PauseIcon, PlayIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { focusClassName } from "./landing-links";

export function StyleVideo({ className }: { className?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    video.play().catch(() => {});
  }, []);

  function onToggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  }

  return (
    <div className={cn("relative", className)}>
      <video
        ref={videoRef}
        muted
        loop
        playsInline
        preload="metadata"
        poster="/images/landing/style-editor.webp"
        aria-label="The style editor: picking the Workshop, Zine and Soft styles and a red and a green accent changes the Kickflip Supply preview beside it."
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        className="size-full object-cover object-top-left"
      >
        <source src="/images/landing/style-editor.mp4" type="video/mp4" />
      </video>
      <button
        type="button"
        onClick={onToggle}
        aria-label={isPlaying ? "Pause the recording" : "Play the recording"}
        className={cn(
          "absolute inset-e-3 bottom-3 inline-flex size-11 items-center justify-center rounded-full bg-black/70 text-white transition-transform hover:scale-105 active:scale-95 motion-reduce:transition-none",
          focusClassName,
        )}
      >
        {isPlaying ? (
          <PauseIcon aria-hidden="true" className="size-4 fill-current" />
        ) : (
          <PlayIcon aria-hidden="true" className="size-4 fill-current" />
        )}
      </button>
    </div>
  );
}
