import { EventHubProducerClient } from "@azure/event-hubs";

// Uses the "events-send" policy: this service can only send, never read
const producer = new EventHubProducerClient(
  process.env.EVENTHUB_CONNECTION_STRING!,
  process.env.EVENTHUB_NAME || "page-views",
);

export async function sendEvent(event: object): Promise<void> {
  await producer.sendBatch([{ body: event }]);
}
