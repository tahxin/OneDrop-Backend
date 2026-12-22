import { Router } from "express";
import { z } from "zod";

import { env } from "../../config/env";

export const chatRouter = Router();

const schema = z.object({ message: z.string().min(2).max(1000) });

const disclaimer =
  "This is general information only. Please consult a healthcare professional for personal medical advice.";

const knowledge = [
  {
    keywords: ["eligible", "eligibility", "can i donate", "who can donate"],
    answer:
      "Most healthy adults aged 18–65 who weigh at least 50 kg can donate whole blood. You should be feeling well, have no active infection, and meet your local blood service's health criteria.",
  },
  {
    keywords: ["prepare", "before", "eat", "drink", "fasting"],
    answer:
      "Eat a light meal, drink plenty of water, and avoid alcohol for 24 hours before donating. Bring a valid ID and wear a shirt with sleeves that roll up easily.",
  },
  {
    keywords: ["process", "how long", "steps", "procedure"],
    answer:
      "Registration and a quick health check come first. The donation itself usually takes 8–12 minutes, and the whole visit is often under an hour. You'll rest briefly afterward with a snack.",
  },
  {
    keywords: ["after", "aftercare", "recover", "rest"],
    answer:
      "Keep the bandage on for a few hours, drink extra fluids, and avoid heavy exercise for the rest of the day. Contact the donation centre if you feel unwell.",
  },
  {
    keywords: ["frequency", "how often", "repeat"],
    answer:
      "Whole blood can usually be donated every 8–12 weeks depending on local rules. Your blood service will confirm the safe interval for you.",
  },
];

function knowledgeAnswer(message: string): string {
  const lower = message.toLowerCase();
  const match = knowledge.find((entry) => entry.keywords.some((word) => lower.includes(word)));
  return match?.answer ??
    "I can help with donor eligibility, how to prepare, what happens during donation, and aftercare. Tell me what you'd like to know.";
}

async function llmAnswer(message: string): Promise<string | null> {
  if (!env.LLM_API_KEY) return null;
  try {
    const response = await fetch(env.LLM_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${env.LLM_API_KEY}`,
      },
      body: JSON.stringify({
        model: env.LLM_MODEL || "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are a friendly blood-donation education assistant. " +
              "Answer in plain text only: no markdown, no bold/asterisks, no headings, no bullet lists. " +
              "Keep replies short (1-2 short paragraphs, under 80 words) about eligibility, preparation, the donation process, or aftercare. " +
              "Never give personal medical advice; always tell users to consult a healthcare professional.",
          },
          { role: "user", content: message },
        ],
        max_tokens: 220,
      }),
      signal: AbortSignal.timeout(15000),
    });

    const payload = (await response.json().catch(() => null)) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { code?: string; type?: string; message?: string };
    } | null;

    if (!response.ok) {
      console.error("Chat LLM request failed", {
        status: response.status,
        code: payload?.error?.code,
        type: payload?.error?.type,
      });
      return null;
    }

    const content = payload?.choices?.[0]?.message?.content?.trim();
    return content || null;
  } catch (error) {
    console.error("Chat LLM request error:", error instanceof Error ? error.message : error);
    return null;
  }
}

chatRouter.post("/", async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Message is required" });
  }

  const answer = (await llmAnswer(parsed.data.message)) ?? knowledgeAnswer(parsed.data.message);
  return res.status(200).json({
    success: true,
    data: { answer: `${answer}\n\n${disclaimer}` },
  });
});
