import { createApp } from "./app";
import { env } from "./config/env";
import { connectMongo, mongoClient } from "./config/mongo";

const app = createApp();

async function start() {
  await connectMongo();
  console.log("MongoDB connected");

  const server = app.listen(env.PORT, () => {
    console.log(`Server running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  const shutdown = () => {
    server.close(async () => {
      await mongoClient.close();
      console.log("Server closed");
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((error) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
