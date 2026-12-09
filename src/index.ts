import "dotenv/config";
import express from "express";
import cors from "cors";
import { detectDevice } from "./device";
import { sendEvent } from "./eventHub";

const EVENT_TYPES = ["page_view", "product_view", "add_to_cart", "checkout"];

const app = express();
app.use(cors());
app.use(express.json({ limit: "10kb" })); // events are small; reject large bodies

// ---------- Health check (used by Kubernetes probes) ----------
app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

/** Returns the value if it is a non-empty string of at most `max` characters. */
function text(value: unknown, max = 200): string | undefined {
  return typeof value === "string" && value.trim() && value.length <= max
    ? value.trim()
    : undefined;
}

// ---------- Receive a clickstream event from store-front ----------
app.post("/api/events", async (req, res) => {
  const body = req.body ?? {};

  // 1. Validate the fields the browser sends
  const eventType = text(body.eventType, 50);
  const sessionId = text(body.sessionId, 100);
  const customerId = text(body.customerId, 100);
  const path = text(body.path);

  if (!eventType || !EVENT_TYPES.includes(eventType)) {
    return res
      .status(400)
      .json({ error: `eventType must be one of ${EVENT_TYPES.join(", ")}` });
  }
  if (!sessionId || !customerId || !path) {
    return res
      .status(400)
      .json({ error: "sessionId, customerId and path are required" });
  }

  // 2. Build the event; the server adds eventTime and deviceType
  const event: Record<string, unknown> = {
    eventType,
    eventTime: new Date().toISOString(),
    sessionId,
    customerId,
    deviceType: detectDevice(req.get("user-agent")),
    path,
  };

  // Optional fields, only kept when they are valid
  if (Number.isInteger(body.productId)) event.productId = body.productId;
  const productName = text(body.productName);
  if (productName) event.productName = productName;
  const orderId = text(body.orderId, 100);
  if (orderId) event.orderId = orderId;

  // 3. Send it to Event Hubs
  try {
    await sendEvent(event);
    console.log(
      `Sent ${event.eventType} from ${event.deviceType} (${event.path})`,
    );
    res.status(202).json({ accepted: true });
  } catch (err) {
    console.error("Failed to send event to Event Hubs:", err);
    res.status(503).json({ error: "Event pipeline unavailable" });
  }
});

// ---------- Start the server ----------
const port = Number(process.env.PORT || 3003);
app.listen(port, () => {
  console.log(`event-service listening on port ${port}`);
});
