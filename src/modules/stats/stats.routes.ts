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

  const rows = await requests()
    .aggregate<{ _id: string; count: number }>([
      { $match: { createdAt: { $type: "date" } } },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$createdAt",
              timezone: "UTC",
            },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ])
    .toArray();

  const counts = new Map<string, number>();
  for (const row of rows) {
    const day = row._id;
    let label: string;
    if (parsed.data.range === "daily") {
      label = day;
    } else if (parsed.data.range === "weekly") {
      const date = new Date(`${day}T00:00:00.000Z`);
      const start = new Date(date);
      start.setUTCDate(start.getUTCDate() - start.getUTCDay());
      label = `Week ${start.toISOString().slice(0, 10)}`;
    } else {
      label = day.slice(0, 7);
    }
    counts.set(label, (counts.get(label) ?? 0) + row.count);
  }

  const series = [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-12)
    .map(([label, count]) => ({ label, count }));

  return res.status(200).json({ success: true, data: series });
});
