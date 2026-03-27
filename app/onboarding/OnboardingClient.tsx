"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Film, ArrowRight, Loader2 } from "lucide-react";

export default function OnboardingClient() {
  const router = useRouter();
  const [movieName, setMovieName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movieName.trim()) return;

    setIsSubmitting(true);
    try {
      const res = await fetch("/api/movie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movieName: movieName.trim() }),
      });

      if (res.ok) {
        // Upon saving the first movie, the backend implicitly sets it as the 'primaryFavoriteMovieId'
        // The dashboard redirect will successfully clear the gate check.
        router.push("/dashboard");
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl relative overflow-hidden">
        
        {/* Cinematic gradient spill */}
        <div className="absolute top-0 right-0 w-64 h-64 bg-violet-600/20 rounded-full blur-[80px] -mr-32 -mt-32 pointer-events-none"></div>

        <div className="flex flex-col items-center text-center space-y-6 relative z-10">
          <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center border border-slate-700 shadow-inner">
            <Film className="w-8 h-8 text-violet-400" />
          </div>
          
          <div className="space-y-2">
            <h1 className="text-2xl font-black text-white tracking-tight">
              Welcome to Movie Memory
            </h1>
            <p className="text-slate-400 text-sm">
              To begin building your cinematic collection, let’s start with your absolute primary favorite movie of all time.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="w-full space-y-4 pt-4">
            <div className="relative">
              <input
                type="text"
                placeholder="e.g. Inception, Interstellar..."
                value={movieName}
                onChange={(e) => setMovieName(e.target.value)}
                disabled={isSubmitting}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-all pr-12"
              />
              <button
                type="submit"
                disabled={!movieName.trim() || isSubmitting}
                className="absolute right-2 top-2 bottom-2 aspect-square bg-violet-600 hover:bg-violet-500 disabled:bg-slate-800 disabled:text-slate-500 text-white rounded-lg flex items-center justify-center transition-colors"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowRight className="w-4 h-4" />
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
