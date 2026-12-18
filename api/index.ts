import type { IncomingMessage, ServerResponse } from "node:http";

import { createApp } from "../src/app";
import { connectMongo } from "../src/config/mongo";

const globalForMongo = globalThis as unknown as { mongoReady?: Promise<void> };

const mongoReady = (globalForMongo.mongoReady ??= connectMongo());
const app = createApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await mongoReady;
  return app(req, res);
}
