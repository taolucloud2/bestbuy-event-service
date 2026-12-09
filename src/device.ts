export type DeviceType = "phone" | "tablet" | "desktop";

/** Classify the client from its User-Agent header. */
export function detectDevice(userAgent: string | undefined): DeviceType {
  const ua = userAgent || "";
  // Tablets first: iPads, and Android devices without "Mobile" in the User-Agent
  if (/iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) {
    return "tablet";
  }
  if (/Mobi|iPhone|Android/i.test(ua)) {
    return "phone";
  }
  return "desktop";
}
