import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import OnboardingClient from "./OnboardingClient";

export default async function OnboardingPage() {
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
  });

  // If the user already has a canonical primary movie, bypass onboarding natively.
  if (dbUser?.primaryFavoriteMovieId) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen bg-[#0a0f1c] flex items-center justify-center p-4">
      <OnboardingClient />
    </main>
  );
}
