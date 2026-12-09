import { BlobServiceClient, ContainerClient } from "@azure/storage-blob";

export interface SummaryRow {
  deviceType: string;
  eventCount: number;
  windowEnd: string;
}

export interface AlertRow {
  eventCount: number;
  windowEnd: string;
}

export interface ProductRow {
  productId: number;
  productName: string;
  views: number;
  addToCart: number;
  windowEnd: string;
}

export interface CustomerRow {
  customerId: string;
  eventCount: number;
  windowEnd: string;
}

let container: ContainerClient | null = null;

function getContainer(): ContainerClient {
  if (!container) {
    const service = BlobServiceClient.fromConnectionString(
      process.env.STORAGE_CONNECTION_STRING!,
    );
    container = service.getContainerClient(
      process.env.ANALYTICS_CONTAINER || "bestbuy-analytics",
    );
  }
  return container;
}

function pad(value: number): string {
  return value.toString().padStart(2, "0");
}

// ASA writes files under {folder}/YYYY/MM/DD/HH/ (UTC)
function hourPrefixes(folder: string, since: Date): string[] {
  const prefixes: string[] = [];
  const time = new Date(since);
  time.setUTCMinutes(0, 0, 0);
  while (time.getTime() <= Date.now()) {
    prefixes.push(
      `${folder}/${time.getUTCFullYear()}/${pad(time.getUTCMonth() + 1)}/${pad(time.getUTCDate())}/${pad(time.getUTCHours())}/`,
    );
    time.setUTCHours(time.getUTCHours() + 1);
  }
  return prefixes;
}

export async function readRows<T>(folder: string, since: Date): Promise<T[]> {
  const client = getContainer();
  const rows: T[] = [];
  for (const prefix of hourPrefixes(folder, since)) {
    for await (const blob of client.listBlobsFlat({ prefix })) {
      const buffer = await client.getBlobClient(blob.name).downloadToBuffer();
      for (const line of buffer.toString("utf8").split("\n")) {
        if (!line.trim()) continue;
        try {
          rows.push(JSON.parse(line) as T);
        } catch {
          // Skip a partially written line
        }
      }
    }
  }
  return rows;
}
