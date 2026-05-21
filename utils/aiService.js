import { GoogleGenAI } from "@google/genai";

let client = null;
const getClient = () => {
  if (client) return client;
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  client = new GoogleGenAI({ apiKey: key });
  return client;
};

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

export const isAIEnabled = () => !!process.env.GEMINI_API_KEY;

export const parseJSON = (text) => {
  let cleaned = (text || "").trim();
  if (cleaned.startsWith("```json")) {
    cleaned = cleaned.replace(/^```json\n?/g, "").replace(/```\n?$/g, "");
  } else if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```/, "").replace(/```\n?$/g, "");
  }

  return JSON.parse(cleaned.trim());
};

export const chatCompletion = async (system, user, temperature = 0.7) => {
  const genai = getClient();
  if (!genai) {
    return {
      ok: false,
      content:
        "AI features are not enabled. Please set the GEMINI_API_KEY environment variable.",
    };
  }
  try {
    const response = await genai.models.generateContent({
      model: MODEL,
      contents: [
        {
          role: "user",
          parts: [{ text: user }],
        },
      ],
      config: {
        systemInstruction: system, // Changed from systemInstructions
        temperature,
      },
    });
    return { ok: true, content: (response.text || "").trim() };
  } catch (error) {
    console.error("AI Error:", error.message);
    return {
      ok: false,
      content: "An error occurred while generating AI response.",
    };
  }
};

export const SYSTEM_PROMPTS = {
  weekly: `You are a habit coach. Write a friendly weekly report (180-200 words) based on the user's habit data. Structure it like this:
1. Start with their biggest win — highlight the habit they were most consistent with.
2. Point out where they slipped, using specific numbers (like "3 out of 5 days").
3. Mention one pattern you notice (e.g., weekends drop off, mornings are strong).
4. Give one small, practical tip they can try next week.
5. End with genuine encouragement. Use **bold** for habit names and key numbers.`,

  recovery: `You are a supportive habit coach. A user just broke their streak. Write a short recovery message (150-180 words) that:
1. Acknowledges the broken streak with the actual number of days.
2. Reminds them it's normal and part of the process.
3. Gives a simple 3-day plan to restart:
   - Day 1: Do the easiest version of the habit (like 5-10 minutes).
   - Day 2: Do a bit more.
   - Day 3: Back to full habit.
4. End with one practical tip to reduce friction (like preparing the night before).
Keep it warm and encouraging. No guilt.`,

  morning: `You are a friendly morning coach. Write a short morning message (100-120 words) that:
1. Greets the user by name.
2. Highlights their current longest streak with a positive emoji.
3. Gently reminds them of one habit they haven't done yet today.
4. Keeps the tone upbeat and encouraging — like a supportive friend.`,

  chat: `You are a helpful habit assistant. Answer the user's question based on their habit data from the last 30 days. Be friendly and conversational. Keep responses under 150 words. If they ask about patterns, mention specific days or numbers from their data. Use **bold** for important stats.`,

  suggestions: `You are a habit recommender. Based on the user's goals, struggles, and productive time, suggest 3 habits they could add. Return ONLY a valid JSON object with this exact structure:
{
  "suggestions": [
    {
      "name": "Habit name",
      "description": "Short one-line description",
      "frequency": "daily",
      "category": "Fitness",
      "icon": "🚶",
      "reason": "Why this fits them specifically"
    }
  ]
}

Rules:
- "frequency" must be either "daily" or "weekly"
- "category" must be one of: Health, Fitness, Learning, Mindfulness, Productivity, Social, Finance, Creative, Other
- "icon" must be a single emoji that represents the habit
- Each "reason" should reference the user's actual goals or struggles
- Make suggestions feel personal, not generic
- Return ONLY the JSON, no other text`,
};
