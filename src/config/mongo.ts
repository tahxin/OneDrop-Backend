import { MongoClient, type Db } from "mongodb";

import { env } from "./env";

const uri = env.MONGODB_URI || "mongodb://127.0.0.1:27017";
const dbName = env.MONGODB_DB_NAME || "onedrop";

export const mongoClient = new MongoClient(uri);
export const db: Db = mongoClient.db(dbName);

export async function connectMongo(): Promise<void> {
  await mongoClient.connect();
}
