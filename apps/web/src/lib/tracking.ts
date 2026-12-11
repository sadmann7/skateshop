export interface TrackingLink {
  carrier: "UPS" | "USPS" | "FedEx" | "DHL";
  href: string;
}

const carriers: {
  carrier: TrackingLink["carrier"];
  pattern: RegExp;
  url: string;
}[] = [
  {
    carrier: "UPS",
    pattern: /^1Z[0-9A-Z]{16}$/,
    url: "https://www.ups.com/track?tracknum=",
  },
  {
    carrier: "USPS",
    pattern: /^(9[2-5]\d{20}|9[2-5]\d{24}|[A-Z]{2}\d{9}US)$/,
    url: "https://tools.usps.com/go/TrackConfirmAction?tLabels=",
  },
  {
    carrier: "FedEx",
    pattern: /^(\d{12}|\d{15}|96\d{20})$/,
    url: "https://www.fedex.com/fedextrack/?trknbr=",
  },
  {
    carrier: "DHL",
    pattern: /^(\d{10}|JJD\d{18})$/,
    url: "https://www.dhl.com/global-en/home/tracking/tracking-express.html?tracking-id=",
  },
];

export function getTrackingLink(trackingNumber: string): TrackingLink | null {
  const number = trackingNumber.replace(/[\s-]/g, "").toUpperCase();
  const match = carriers.find(({ pattern }) => pattern.test(number));
  if (!match) return null;
  return {
    carrier: match.carrier,
    href: `${match.url}${encodeURIComponent(number)}`,
  };
}
