import type { IncomingMessage, ServerResponse } from "node:http";

import { createApp } from "../src/app";
import { connectMongo } from "../src/config/mongo";

const globalForMongo = globalThis as unknown as {
  mongoReady?: Promise<void> | null;
};

const app = createApp();

function getMongoReady(): Promise<void> {
  if (!globalForMongo.mongoReady) {
    globalForMongo.mongoReady = connectMongo().catch((error: unknown) => {
      // Do not poison the warm instance with a rejected promise: retry on the next request.
      globalForMongo.mongoReady = null;
      throw error;
    });
  }
  return globalForMongo.mongoReady;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    await getMongoReady();
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    res.statusCode = 503;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ success: false, message: "Database unavailable" }));
    return;
  }

  return app(req, res);
}
