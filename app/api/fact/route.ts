import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { openai } from "@/lib/openai";
import { NextResponse } from "next/server";

const CACHE_TTL_MS = 60_000; // 60 seconds
const OPENAI_TIMEOUT_MS = 5_000; // 5 seconds

export async function GET(req: Request) {
  // ── 1. Auth guard ──────────────────────────────────────────────
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const movieId = searchParams.get("movieId");

  if (!movieId) {
    return NextResponse.json({ error: "Missing movieId parameter" }, { status: 400 });
  }

  const userId = session.user.id;

  // ── 2. Fetch specific movie for this user ──────────────────────
  const movie = await prisma.movie.findUnique({
    where: { id: movieId },
    select: { name: true, userId: true },
  });

  // Verify ownership
  if (!movie || movie.userId !== userId) {
    return NextResponse.json(
      { error: "Movie not found or unauthorized access." },
      { status: 404 }
    );
  }

  const movieName = movie.name;

  // ── 3. Fetch last fact for this specific movie ─────────────────
  const lastFact = await prisma.fact.findFirst({
    where: { userId, movieId },
    orderBy: { createdAt: "desc" },
  });

  // ── 4. Cache hit: fact is < 60s old → return immediately ──────
  if (
    lastFact &&
    Date.now() - new Date(lastFact.createdAt).getTime() < CACHE_TTL_MS
  ) {
    return NextResponse.json({ fact: lastFact.text, cached: true });
  }

  // ── 5. Concurrency guard via Atomic Update ────────────────────
  let lockAcquired = false;

  const lockResult = await prisma.movie.updateMany({
    where: { id: movieId, userId, generationLock: false },
    data: { generationLock: true },
  });

  if (lockResult.count === 0) {
    if (lastFact) {
      return NextResponse.json({ fact: lastFact.text, cached: true });
    }
    return NextResponse.json(
      { error: "Fact generation already in progress. Try again shortly." },
      { status: 429 }
    );
  }

  lockAcquired = true;

  // ── 6. Generate fact with timeout guard ───────────────────────
  try {
    const openaiCall = openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "user",
          content: `Give exactly ONE fun fact about the movie "${movieName}". Maximum 20 words, one sentence only. No preamble.`,
        },
      ],
      temperature: 0.7,
      max_tokens: 40,
    });

    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("OPENAI_TIMEOUT")), OPENAI_TIMEOUT_MS)
    );

    const result = await Promise.race([openaiCall, timeout]);
    const factText =
      result.choices[0]?.message?.content?.trim() ??
      "No fact available at this time.";

    // ── 7. Persist new fact ──────────────────────────────────────
    await prisma.fact.create({
      data: { text: factText, movieId, movieName, userId },
    });

    return NextResponse.json({ fact: factText, cached: false });
  } catch (err: unknown) {
    console.error("[Fact Generation Error]:", err);
    
    // ── 8. Failure handling ──────────────────────────────────────
    const reason =
      err instanceof Error && err.message === "OPENAI_TIMEOUT"
        ? "OpenAI request timed out."
        : "Failed to generate a fact right now.";

    if (lastFact) {
      return NextResponse.json({
        fact: lastFact.text,
        cached: true,
        warning: `${reason} Showing last known fact.`,
      });
    }

    return NextResponse.json(
      { error: `${reason} No cached fact available.` },
      { status: 503 }
    );
  } finally {
    // ── 9. ALWAYS release lock — even on crash ───────────────────
    if (lockAcquired) {
      await prisma.movie
        .update({
          where: { id: movieId },
          data: { generationLock: false },
        })
        .catch(() => {
          console.error("[fact/route] Failed to release generationLock for", movieId);
        });
    }
  }
}
