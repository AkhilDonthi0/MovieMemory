import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import DashboardClient from "@/components/DashboardClient";

export default async function DashboardPage() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/");
  }

  // Fetch User explicitly to ascertain primary favorite status (Take-Home Requirement)
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
  });

  if (!dbUser?.primaryFavoriteMovieId) {
    redirect("/onboarding");
  }

  // Fetch all saved movies for this user securely
  const movies = await prisma.movie.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
  });

  return (
    <DashboardClient 
      user={{
        name: session.user.name ?? null,
        email: session.user.email ?? null,
        image: session.user.image ?? null,
      }}
      initialMovies={movies}
      primaryFavoriteMovieId={dbUser.primaryFavoriteMovieId}
    />
  );
}
