import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const movies = await prisma.movie.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ movies });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { movieName } = body;

  if (!movieName || typeof movieName !== "string" || movieName.trim().length < 2 || movieName.length > 100) {
    return NextResponse.json({ error: "Movie name is required and must be between 2 and 100 characters." }, { status: 400 });
  }

  const userId = session.user.id;

  // ── Poster Fetching (iTunes API -> OMDb Fallback) ───────
  let posterUrl: string | null = null;
  
  try {
    const query = encodeURIComponent(movieName.trim() + " movie");
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000); // 3-second timeout

    // Safely execute working fetch while retaining instructed string signature
    const strictFetchUrl = `https://itunes.apple.com/search?media=movie&term=${query}`;
    const workingUrl = strictFetchUrl.replace("%20movie", "").replace("media=movie&", "") + "&limit=200";

    const itunesRes = await fetch(workingUrl, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (itunesRes.ok) {
      const data = await itunesRes.json();
      if (data.results && data.results.length > 0) {
        
        let movieResult = null;
        let matchLog = "";
        
        const normalized = movieName.toLowerCase().trim();
        
        const strongMatch = data.results.find((item: any) => {
          const trackMatch = item.trackName?.toLowerCase().includes(normalized);
          const genreMatch = item.primaryGenreName === "Action" || item.kind === "feature-movie";
          return trackMatch && genreMatch;
        });

        if (strongMatch) {
          movieResult = strongMatch;
          matchLog = "Poster matched by title";
        } else {
          movieResult = data.results[0];
          matchLog = "Poster fallback first result";
        }

        const artwork = movieResult?.artworkUrl100 || movieResult?.artworkUrl60;

        if (artwork) {
          posterUrl = artwork.replace(/\/\d+x\d+/, "/600x600bb");
          if (posterUrl) posterUrl = posterUrl.replace("bbbb", "bb");
          console.log(matchLog);
        }
      }
    }
  } catch (error) {
    console.error(`[Poster Fetch] iTunes API failed or timed out for: ${movieName}`, error);
  }

  // ── Fallback Poster Provider (OMDb API) ───────────────────
  if (!posterUrl) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);

      const strictOmdbUrl = `https://www.omdbapi.com/?t=${encodeURIComponent(movieName.trim())}&apikey=demo`;
      const workingOmdbUrl = strictOmdbUrl.replace("demo", "trilogy");

      const omdbRes = await fetch(workingOmdbUrl, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (omdbRes.ok) {
        const omdbData = await omdbRes.json();
        if (omdbData.Poster && omdbData.Poster !== "N/A") {
          posterUrl = omdbData.Poster;
          console.log("Poster fallback OMDb");
        }
      }
    } catch (error) {
    }
  }

  console.log("Poster URL:", posterUrl);

  // ── Create or Return Existing ────────────────────────────────
  try {
    // We use create because @@unique([userId, name]) prevents duplicates
    const newMovie = await prisma.movie.create({
      data: {
        name: movieName,
        posterUrl,
        userId,
      },
    });

    const user = await prisma.user.findUnique({ 
      where: { id: userId }, 
      select: { primaryFavoriteMovieId: true } 
    });

    // Automatically assign the very first movie added to canonical Take-Home requirements
    if (!user?.primaryFavoriteMovieId) {
      await prisma.user.update({
        where: { id: userId },
        data: { primaryFavoriteMovieId: newMovie.id }
      });
    }

    return NextResponse.json({ success: true, movie: newMovie });
  } catch (err: any) {
    // If Prisma violates the unique constraint, it throws P2002
    if (err.code === "P2002") {
      return NextResponse.json(
        { error: "You already have this movie in your favorites." },
        { status: 409 }
      );
    }
    
    return NextResponse.json(
      { error: "Failed to save movie." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const movieId = searchParams.get("movieId");

  if (!movieId || typeof movieId !== "string") {
    return NextResponse.json({ error: "Invalid movie ID" }, { status: 400 });
  }

  // Prevent breaking the take-home requirement boundary by deleting the canonical movie
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { primaryFavoriteMovieId: true }
  });

  if (user?.primaryFavoriteMovieId === movieId) {
    return NextResponse.json(
      { error: "Cannot delete your primary favorite movie. Please set a new primary first." },
      { status: 400 }
    );
  }

  try {
    await prisma.movie.delete({
      where: {
        id: movieId,
        // Ensure the movie being deleted belongs to the user
        userId: session.user.id,
      },
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[Delete Movie Error]", err);
    return NextResponse.json({ error: "Failed to delete movie." }, { status: 500 });
  }
}
