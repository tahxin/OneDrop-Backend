import { getAuth } from "../lib/auth";
import { users } from "../config/collections";
import { connectMongo, mongoClient } from "../config/mongo";
import { env } from "../config/env";

async function main() {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env first");
  }

  await connectMongo();

  const existing = await users().findOne({ email: env.ADMIN_EMAIL });
  if (!existing) {
    const auth = await getAuth();
    const result = await auth.api.signUpEmail({
      body: {
        name: "OneDrop Admin",
        email: env.ADMIN_EMAIL,
        password: env.ADMIN_PASSWORD,
        bloodGroup: "O+",
        district: "Dhaka",
        upazila: "Dhaka Sadar",
      },
    });
    if (!result?.user) throw new Error("Admin sign-up failed");
  }

  const updated = await users().findOneAndUpdate(
    { email: env.ADMIN_EMAIL },
    { $set: { role: "admin", status: "active" } },
    { returnDocument: "after" },
  );
  const doc = (updated as { value?: { email?: string; role?: string } | null })?.value ?? updated;
  if (!doc) throw new Error("Admin account could not be updated");

  console.log(`Admin ready: ${String(doc.email)} (role: ${String(doc.role)})`);
}

main()
  .catch((error) => {
    console.error("Admin seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoClient.close();
  });
