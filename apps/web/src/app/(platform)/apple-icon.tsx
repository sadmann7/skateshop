import { ImageResponse } from "next/og";

import { ogColors } from "@/lib/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        backgroundColor: ogColors.foreground,
      }}
    >
      <svg width={124} height={124} viewBox="0 0 22 22">
        <rect
          x="1"
          y="5.25"
          width="20"
          height="8"
          rx="4"
          fill={ogColors.background}
        />
        <circle cx="6" cy="16.75" r="2" fill={ogColors.coping} />
        <circle cx="16" cy="16.75" r="2" fill={ogColors.coping} />
      </svg>
    </div>,
    size,
  );
}
