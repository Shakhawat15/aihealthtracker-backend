import Habit from "../models/Habit.js";
import HabitLog from "../models/HabitLog.js";
import AIIssight from "../models/AIInsight.js";
import { chatCompletion, SYSTEM_PROMPTS } from "../utils/aiService.js";
import { lastNDays, calcStreak, todayKey } from "../utils/dateHelpers.js";

const buildWeeklyContext = async (userId) => {
  const habits = await Habit.find({ userId, isArchived: false });
  const days = lastNDays(7);
  const logs = await HabitLog.find({
    userId,
    completedDate: { $gte: days[0], $lte: days[days.length - 1] },
  });

  const perHabit = habits.map((h) => {
    const completed = logs.filter(
      (l) => String(l.habitId) === String(h._id),
    ).length;
    return {
      name: h.name,
      category: h.category,
      frequency: h.frequency,
      completedDays: completed,
      targetDays: h.targetDays,
    };
  });

  return { days, perHabit };
};

export const weeklyReport = async (req, res) => {
  try {
    const ctx = await buildWeeklyContext(req.user._id);

    if (!ctx.perHabit || !ctx.perHabit.length) {
      return res.json({
        content:
          "You don't have any active habits yet. Create your first habit to start tracking. I'll generate a weekly report for you every week with insights and suggestions to help you stay on track!",
      });
    }

    const userMsg = `Here is the user's habit data for the past 7 days (${ctx.days[0]} to ${ctx.days[6]}):\n\n${ctx.perHabit
      .map(
        (h) =>
          `${h.name} (${h.category}, ${h.frequency}): completed ${h.completedDays} of ${h.targetDays} days`,
      )
      .join("\n")}\n\nPlease write the personalised weekly report now.`;

    const { ok, content } = await chatCompletion(
      SYSTEM_PROMPTS.weekly,
      userMsg,
    );

    if (!ok) {
      return res.status(500).json({ message: content });
    }

    await AIIssight.create({
      userId: req.user._id,
      type: "weekly",
      content,
    });

    return res.json({ content });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const suggestHabits = async (req, res) => {
  try {
    const { goals, productiveTime, struggles } = req.body;
    const userMsg = `User goals: ${goals || "not provided"}\nMost productive time: ${productiveTime || "not provided"}\nCurrent struggles: ${struggles || "not provided"}`;

    // Fix: call with separate params, not an object
    const { ok, content } = await chatCompletion(
      SYSTEM_PROMPTS.suggestions,
      userMsg,
    );

    let suggestions = [];

    if (ok && content) {
      try {
        const parsed = JSON.parse(content.replace(/```json|```/g, "").trim());
        suggestions = parsed.suggestions || [];
      } catch (parseErr) {
        console.error("Failed to parse AI suggestions:", parseErr.message);
        suggestions = [];
      }
    }

    // Fallback suggestions with correct categories, icons, and reasons
    if (!suggestions.length) {
      suggestions = [
        {
          name: "10-minute morning walk",
          description: "Start the day with light movement and fresh air.",
          frequency: "daily",
          category: "Fitness",
          icon: "🚶",
          reason: "Low-friction way to build consistency early in the day.",
        },
        {
          name: "Read 5 pages",
          description: "Short daily reading to build a learning routine.",
          frequency: "daily",
          category: "Learning",
          icon: "📖",
          reason: "Compounds into significant knowledge over weeks.",
        },
        {
          name: "Hydration reminder",
          description: "Drink a glass of water every 2 hours.",
          frequency: "daily",
          category: "Health",
          icon: "💧",
          reason: "Simple habit with immediate energy and focus benefits.",
        },
      ];
    }

    await AIIssight.create({
      userId: req.user._id,
      type: "suggestion",
      content: JSON.stringify({ suggestions }),
      meta: { goals, productiveTime, struggles },
    });

    return res.json({ suggestions });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const recoveryPlan = async (req, res) => {
  try {
    const { habitId } = req.body;

    // Fix: Use _id instead of id
    const habit = await Habit.findOne({
      _id: habitId,
      userId: req.user._id,
    });
    if (!habit) return res.status(404).json({ message: "Habit not found" });

    const logs = await HabitLog.find({
      userId: req.user._id,
      habitId,
    }).sort({ completedDate: -1 });

    const keys = logs.map((l) => l.completedDate);
    const { current, longest } = calcStreak(keys);

    const userMsg = `Habit: ${habit.name} (${habit.category}).\nDescription: ${habit.description || "none"}.\nCurrent streak: ${current} days.\nLongest ever: ${longest} days.\nThe user has just broken their streak. Please provide a warm, empathetic 3-day recovery plan to help them get back on track.`;

    // Fix: Call with separate params, not an object
    const { ok, content } = await chatCompletion(
      SYSTEM_PROMPTS.recovery,
      userMsg,
    );

    if (!ok) {
      return res.status(500).json({ message: content });
    }

    await AIIssight.create({
      userId: req.user._id,
      type: "recovery",
      content,
      meta: { habitId },
    });

    return res.json({ content });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const chatAnalysis = async (req, res) => {
  try {
    const { question } = req.body;
    if (!question)
      return res.status(400).json({ message: "Question is required" });

    const habits = await Habit.find({
      userId: req.user._id,
      isArchived: false,
    });
    const days = lastNDays(30);
    const logs = await HabitLog.find({
      userId: req.user._id,
      completedDate: { $gte: days[0], $lte: days[days.length - 1] },
    });

    const context = habits
      .map((h) => {
        const hLogs = logs.filter((l) => String(l.habitId) === String(h._id));
        const byDow = [0, 0, 0, 0, 0, 0, 0];
        for (const l of hLogs) {
          const dow = new Date(l.completedDate).getDay();
          byDow[dow]++;
        }
        return `${h.name} (${h.category}): ${hLogs.length}/30 in last 30 days, by weekday [Sun, Mon, Tue, Wed, Thu, Fri, Sat] = [${byDow.join(", ")}]`;
      })
      .join("\n");

    const userMsg = `User question: ${question}\n\nUser data for last 30 days:\n${context}\n\nPlease provide a helpful answer based on the user's data.`;

    // Fix 1: Call with separate params
    // Fix 2: Use userMsg as the second argument, not wrapped in object
    const { ok, content } = await chatCompletion(SYSTEM_PROMPTS.chat, userMsg);

    if (!ok) {
      return res.status(500).json({ message: content });
    }

    await AIIssight.create({
      userId: req.user._id,
      type: "chat",
      content,
      meta: { question },
    });
    return res.json({ content });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const morningMotivation = async (req, res) => {
  try {
    const habits = await Habit.find({
      userId: req.user._id,
      isArchived: false,
    });

    if (!habits.length) {
      return res.json({
        content:
          "Good morning! You don't have any active habits yet. Create your first habit to start tracking. I'll provide a personalised morning briefing every day to help you stay motivated and on track!",
      });
    }

    const days = lastNDays(30);
    const logs = await HabitLog.find({
      userId: req.user._id,
      completedDate: { $gte: days[0], $lte: days[days.length - 1] },
    });

    const ctx = habits
      .map((h) => {
        const hLogs = logs
          .filter((l) => String(l.habitId) === String(h._id))
          .map((l) => l.completedDate)
          .sort()
          .reverse();
        const { current } = calcStreak(hLogs);
        return `${h.name}: current streak ${current} days`;
      })
      .join("\n");

    const today = todayKey();
    const todayLogs = logs.filter((l) => l.completedDate === today);
    const done = todayLogs.length;
    const total = habits.length;

    const userMsg = `Today's date: ${today}\nUser has ${habits.length} active habits. They have completed ${done} out of ${total} habits today.\n\nHere is the current streak info for each habit:\n${ctx}\n\nPlease provide a warm, motivating morning briefing based on this information. Greet the user by name and keep it concise and encouraging!`;

    // Fix: Call with separate params
    const { ok, content } = await chatCompletion(
      SYSTEM_PROMPTS.morning,
      userMsg,
    );

    if (!ok) {
      return res.status(500).json({ message: content });
    }

    await AIIssight.create({
      userId: req.user._id,
      type: "morning",
      content,
    });
    res.json({ content });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};
