import { AlertRow, CustomerRow, ProductRow, SummaryRow } from "./blob";

const DEVICES = ["phone", "tablet", "desktop"] as const;
type Device = (typeof DEVICES)[number];

const ALERT_GAP_MS = 10_000;

export interface AnalyticsRows {
  summary: SummaryRow[];
  alerts: AlertRow[];
  products: ProductRow[];
  customers: CustomerRow[];
}

interface TrafficWindow {
  windowEnd: string;
  phone: number;
  tablet: number;
  desktop: number;
  total: number;
}

interface TrafficAlert {
  start: string;
  end: string;
  peakCount: number;
}

interface ProductStat {
  productId: number;
  productName: string;
  views: number;
  addToCart: number;
  addToCartRate: number | null;
}

// ASA timestamps have 7 fractional digits; keep 3 for JS Date
function toTime(value: string): number {
  return new Date(value.replace(/(\.\d{3})\d+/, "$1")).getTime();
}

function isDevice(value: string): value is Device {
  return (DEVICES as readonly string[]).includes(value);
}

function buildWindows(rows: SummaryRow[]) {
  const totals: Record<Device, number> = { phone: 0, tablet: 0, desktop: 0 };
  const windows = new Map<number, TrafficWindow>();

  for (const row of rows) {
    const time = toTime(row.windowEnd);
    let window = windows.get(time);
    if (!window) {
      window = {
        windowEnd: new Date(time).toISOString(),
        phone: 0,
        tablet: 0,
        desktop: 0,
        total: 0,
      };
      windows.set(time, window);
    }
    if (isDevice(row.deviceType)) {
      window[row.deviceType] += row.eventCount;
      totals[row.deviceType] += row.eventCount;
    }
    window.total += row.eventCount;
  }

  const sorted = [...windows.values()].sort((a, b) =>
    a.windowEnd.localeCompare(b.windowEnd),
  );
  return { totals, windows: sorted };
}

// Merge consecutive sliding-window rows into one alert
function buildAlerts(rows: AlertRow[]): TrafficAlert[] {
  const alerts: TrafficAlert[] = [];
  let lastTime = 0;
  const sorted = rows
    .map((row) => ({ time: toTime(row.windowEnd), count: row.eventCount }))
    .sort((a, b) => a.time - b.time);

  for (const row of sorted) {
    const iso = new Date(row.time).toISOString();
    const current = alerts[alerts.length - 1];
    if (current && row.time - lastTime <= ALERT_GAP_MS) {
      current.end = iso;
      current.peakCount = Math.max(current.peakCount, row.count);
    } else {
      alerts.push({ start: iso, end: iso, peakCount: row.count });
    }
    lastTime = row.time;
  }
  return alerts.reverse();
}

function buildProducts(rows: ProductRow[]): ProductStat[] {
  const products = new Map<number, ProductStat>();
  for (const row of rows) {
    let product = products.get(row.productId);
    if (!product) {
      product = {
        productId: row.productId,
        productName: row.productName,
        views: 0,
        addToCart: 0,
        addToCartRate: 0,
      };
      products.set(row.productId, product);
    }
    product.views += row.views;
    product.addToCart += row.addToCart;
  }

  for (const product of products.values()) {
    product.addToCartRate =
      product.views > 0
        ? Math.round((product.addToCart / product.views) * 100)
        : null;
  }

  return [...products.values()].sort(
    (a, b) => b.views - a.views || b.addToCart - a.addToCart,
  );
}

export function buildReport(since: Date, rows: AnalyticsRows) {
  const sinceTime = since.getTime();
  const recent = <T extends { windowEnd: string }>(list: T[]) =>
    list.filter((row) => toTime(row.windowEnd) >= sinceTime);

  const { totals, windows } = buildWindows(recent(rows.summary));
  const uniqueCustomers = new Set(
    recent(rows.customers).map((row) => row.customerId),
  ).size;

  return {
    since: since.toISOString(),
    generatedAt: new Date().toISOString(),
    totals,
    uniqueCustomers,
    windows,
    alerts: buildAlerts(recent(rows.alerts)),
    products: buildProducts(recent(rows.products)),
  };
}
