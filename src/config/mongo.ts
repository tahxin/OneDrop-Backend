import { MongoClient, type Db } from "mongodb";

import { env } from "./env";

const uri = env.MONGODB_URI || (env.NODE_ENV === "production" ? "" : "mongodb://127.0.0.1:27017");

if (!uri) {
  throw new Error("MONGODB_URI is required in production");
}

const dbName = env.MONGODB_DB_NAME || "onedrop";

export const mongoClient = new MongoClient(uri, {
  serverSelectionTimeoutMS: 5000,
  connectTimeoutMS: 5000,
});
export const db: Db = mongoClient.db(dbName);

export async function connectMongo(): Promise<void> {
  await mongoClient.connect();
}
