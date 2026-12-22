import { Router } from "express";
import { z } from "zod";

import { funds, requests, users } from "../../config/collections";
import { requireAuth, requireRole } from "../auth/auth.middleware";

export const statsRouter = Router();

const rangeSchema = z.object({
  range: z.enum(["daily", "weekly", "monthly"]).default("daily"),
});

statsRouter.get("/me", requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const [myRequests, myPending, myDonations, completedDonations] = await Promise.all([
    requests().countDocuments({ requesterId: userId }),
    requests().countDocuments({ requesterId: userId, status: "pending" }),
    requests().countDocuments({ donorId: userId }),
    requests().countDocuments({ donorId: userId, status: "done" }),
  ]);

  return res.status(200).json({
    success: true,
    data: { myRequests, myPending, myDonations, completedDonations },
  });
});

statsRouter.use(requireAuth, requireRole("admin", "volunteer"));

statsRouter.get("/", async (_req, res) => {
  const [totalUsers, totalFundingResult, totalRequests] = await Promise.all([
    users().countDocuments({ role: "donor" }),
    funds()
      .aggregate<{ total: number }>([
        { $match: { paymentStatus: "success" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ])
      .toArray(),
    requests().countDocuments({}),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      totalUsers,
      totalFunding: totalFundingResult[0]?.total ?? 0,
      totalRequests,
    },
  });
});

statsRouter.get("/requests-chart", async (req, res) => {
  const parsed = rangeSchema.safeParse(req.query);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid range" });
  }

  const docs = await requests().find({}, { projection: { createdAt: 1 } }).toArray();
  const counts = new Map<string, number>();

  for (const doc of docs) {
    const date = new Date(doc.createdAt);
    let label: string;
    if (parsed.data.range === "daily") {
      label = date.toISOString().slice(0, 10);
    } else if (parsed.data.range === "weekly") {
      const start = new Date(date);
      start.setDate(start.getDate() - start.getDay());
      label = `Week ${start.toISOString().slice(0, 10)}`;
    } else {
      label = date.toISOString().slice(0, 7);
    }
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  const series = [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([label, count]) => ({ label, count }));

  return res.status(200).json({ success: true, data: series });
});
