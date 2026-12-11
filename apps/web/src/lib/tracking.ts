export interface TrackingLink {
  carrier: "UPS" | "USPS" | "FedEx" | "DHL";
  href: string;
}

const trackingUrls: Record<TrackingLink["carrier"], string> = {
  UPS: "https://www.ups.com/track?tracknum=",
  USPS: "https://tools.usps.com/go/TrackConfirmAction?tLabels=",
  FedEx: "https://www.fedex.com/fedextrack/?trknbr=",
  DHL: "https://www.dhl.com/global-en/home/tracking/tracking-express.html?tracking-id=",
};

const carrierPatterns: [TrackingLink["carrier"], RegExp][] = [
  ["UPS", /^1Z[0-9A-Z]{16}$/],
  ["USPS", /^(9[2-5]\d{20}|9[2-5]\d{24}|[A-Z]{2}\d{9}US)$/],
  ["FedEx", /^96\d{20}$/],
  ["DHL", /^JJD\d{18}$/],
];

// Regional carriers elsewhere use the same digit counts, so these only hold for US stores.
const usDigitPatterns: [TrackingLink["carrier"], RegExp][] = [
  ["FedEx", /^(\d{12}|\d{15})$/],
  ["DHL", /^\d{10}$/],
];

export function getTrackingLink(
  trackingNumber: string,
  storeCountry: string,
): TrackingLink | null {
  const number = trackingNumber.replace(/[\s-]/g, "").toUpperCase();
  const patterns =
    storeCountry === "us"
      ? [...carrierPatterns, ...usDigitPatterns]
      : carrierPatterns;
  const carrier = patterns.find(([, pattern]) => pattern.test(number))?.[0];
  if (!carrier) return null;
  return {
    carrier,
    href: `${trackingUrls[carrier]}${encodeURIComponent(number)}`,
  };
}
