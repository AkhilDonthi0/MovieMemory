"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Film, Sparkles, Loader2 } from "lucide-react";

export default function OnboardingClient({
  userName,
}: {
  userName: string;
}) {
  const [movie, setMovie] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (movie.trim().length < 2) {
      setError("Please enter a valid movie name.");
      return;
    }
    
    setLoading(true);
    setError("");
    
    try {
      const res = await fetch("/api/movie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movie }),
      });
      
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to save movie");
      }
      
      // Force router refresh so the dashboard sees the new state
      router.refresh();
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-950 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background glow effects */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 right-0 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-violet-600/10 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 w-full max-w-md bg-gray-900 border border-gray-800 rounded-2xl shadow-2xl overflow-hidden backdrop-blur-sm">
        <div className="p-8 pb-6 border-b border-gray-800">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-violet-500/10 rounded-lg">
              <Film className="w-5 h-5 text-violet-400" />
            </div>
            <h1 className="text-xl font-semibold text-white">Welcome, {userName}</h1>
          </div>
          <p className="text-gray-400 text-sm mt-2">
            To get started, what's your absolute favorite movie? We'll use this to generate fun facts.
          </p>
        </div>
        
        <div className="p-8 pt-6">
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="movie" className="text-sm font-medium text-gray-300">
                Favorite Movie
              </label>
              <input
                id="movie"
                type="text"
                autoFocus
                placeholder="e.g. Inception, The Matrix, Spirited Away..."
                value={movie}
                onChange={(e) => {
                  setMovie(e.target.value);
                  setError("");
                }}
                disabled={loading}
                className="w-full bg-gray-950 border border-gray-800 focus:border-violet-500 rounded-xl px-4 py-3 text-white placeholder:text-gray-600 transition-colors focus:ring-1 focus:ring-violet-500 outline-none"
              />
              {error && <p className="text-red-400 text-sm mt-1">{error}</p>}
            </div>

            <button
              type="submit"
              disabled={loading || movie.trim().length < 2}
              className="w-full flex items-center justify-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:bg-gray-800 disabled:text-gray-500 text-white font-medium py-3 rounded-xl transition-colors mt-2"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Save and Continue
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
