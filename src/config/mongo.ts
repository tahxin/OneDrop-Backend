import { MongoClient, type Db } from "mongodb";

import { env } from "./env";

const uri = env.MONGODB_URI || "mongodb://127.0.0.1:27017";

export const mongoClient = new MongoClient(uri);
export const db: Db = mongoClient.db("blood_donation");

export async function connectMongo(): Promise<void> {
  await mongoClient.connect();
}
