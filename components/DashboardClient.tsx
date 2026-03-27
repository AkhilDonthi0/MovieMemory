"use client";

import { useState, useEffect } from "react";
import { signOut } from "next-auth/react";
import { LogOut, Sparkles, Loader2, AlertCircle, Plus, Clock, User as UserIcon, Film, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";

// The shape of Movie returned by our Prisma query
interface Movie {
  id: string;
  name: string;
  posterUrl: string | null;
}

interface DashboardProps {
  user: {
    name: string | null;
    email: string | null;
    image: string | null;
  };
  initialMovies: Movie[];
  primaryFavoriteMovieId: string;
}

export default function DashboardClient({ user, initialMovies, primaryFavoriteMovieId }: DashboardProps) {
  const router = useRouter();
  
  const [movies, setMovies] = useState<Movie[]>(initialMovies);
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(primaryFavoriteMovieId);
  const [searchQuery, setSearchQuery] = useState("");
  // Add Movie States
  const [newMovieName, setNewMovieName] = useState("");
  const [addingMovie, setAddingMovie] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Internal facts dictionary keyed by movieId to avoid fetching wiped states when toggling quickly
  const [factStates, setFactStates] = useState<Record<string, { fact: string | null; loading: boolean; isCached: boolean | null; warning: string | null; lastUpdated: Date | null; error: string | null }>>({});

  const displayName = user.name || "Anonymous User";
  const initials = displayName.split(" ").map((n) => n[0]).join("").substring(0, 2).toUpperCase();

  // Timeago logic
  const [timeAgo, setTimeAgo] = useState<string>("");

  useEffect(() => {
    const activeState = selectedMovieId ? factStates[selectedMovieId] : null;
    if (!activeState?.lastUpdated) {
      setTimeAgo("");
      return;
    }
    const updateTimer = () => {
      const seconds = Math.floor((Date.now() - activeState.lastUpdated!.getTime()) / 1000);
      if (seconds < 60) setTimeAgo(`${seconds} seconds ago`);
      else setTimeAgo(`${Math.floor(seconds / 60)} minutes ago`);
    };
    updateTimer();
    const interval = setInterval(updateTimer, 5000);
    return () => clearInterval(interval);
  }, [selectedMovieId, factStates]);

  const handleAddMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);

    const trimmed = newMovieName.trim();
    if (!trimmed || addingMovie) return;

    if (trimmed.length < 2 || trimmed.length > 100) {
      setAddError("Movie name must be between 2 and 100 characters.");
      return;
    }

    setAddingMovie(true);
    try {
      const res = await fetch("/api/movie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ movieName: trimmed }),
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Failed to add movie");
      }
      
      const { movie } = await res.json();
      
      // Optimistically append the new poster immediately
      setMovies((prev) => [movie, ...prev]);
      setSelectedMovieId(movie.id);
      setNewMovieName("");
      
      router.refresh();
    } catch (err: any) {
      setAddError(err.message);
    } finally {
      setAddingMovie(false);
    }
  };

  const handleGenerateFact = async () => {
    if (!selectedMovieId) return;

    // Mutate specifically this movie's fact state
    setFactStates((prev) => ({
      ...prev,
      [selectedMovieId]: { fact: null, loading: true, isCached: null, warning: null, lastUpdated: null, error: null }
    }));
    
    try {
      const res = await fetch(`/api/fact?movieId=${selectedMovieId}`);
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || "Failed to generate fact");
      }
      
      setFactStates((prev) => ({
        ...prev,
        [selectedMovieId]: {
          fact: data.fact,
          isCached: data.cached,
          warning: data.warning || null,
          lastUpdated: new Date(),
          error: null,
          loading: false,
        }
      }));
    } catch (err: any) {
      setFactStates((prev) => ({
        ...prev,
        [selectedMovieId]: { ...prev[selectedMovieId], loading: false, error: err.message }
      }));
    }
  };

  const handleDeleteMovie = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to remove this movie?")) return;

    try {
      const res = await fetch(`/api/movie?movieId=${id}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Failed to delete movie");
      }

      setMovies((prev) => prev.filter((m) => m.id !== id));
      if (selectedMovieId === id) {
        setSelectedMovieId(null);
      }
      router.refresh();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const selectedMovie = movies.find((m) => m.id === selectedMovieId);
  const activeFactState = selectedMovieId ? factStates[selectedMovieId] : null;

  return (
    <div className="min-h-screen bg-[#0a0f1c] text-slate-200 p-4 md:p-8 font-sans selection:bg-violet-500/30">
      <div className="max-w-6xl mx-auto space-y-10">
        
        {/* Navigation/Header Inline */}
        <header className="flex items-center justify-between pb-6 border-b border-white/5">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-violet-500/10 backdrop-blur-md rounded-2xl border border-violet-500/20 shadow-inner">
              <Film className="w-6 h-6 text-violet-400" />
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
              Movie Memory
            </h1>
          </div>
          
          <div className="flex items-center gap-6">
            {/* Quick Profile Info */}
            <div className="hidden md:flex items-center gap-3">
              <div className="text-right">
                <p className="text-sm font-bold text-white tracking-tight">{displayName}</p>
              </div>
              <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 overflow-hidden shadow-inner flex items-center justify-center">
                {user.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.image} alt={displayName} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-sm font-bold text-slate-400">{initials}</span>
                )}
              </div>
            </div>

            <button
              onClick={() => signOut({ callbackUrl: "/" })}
              className="flex items-center gap-2 p-2.5 md:px-4 md:py-2.5 text-sm font-medium text-slate-400 hover:text-white hover:bg-slate-800/80 rounded-xl transition-all"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">Sign out</span>
            </button>
          </div>
        </header>

        <div className="grid lg:grid-cols-[1fr,400px] gap-10 items-start">
          
          {/* Left Column: Movie Poster Selection */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-white tracking-tight">Your Collection</h2>
              
              {/* Add Movie Bar */}
              <div className="flex flex-col items-end gap-1">
                <form onSubmit={handleAddMovie} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newMovieName}
                    onChange={(e) => {
                      setNewMovieName(e.target.value);
                      if (addError) setAddError(null);
                    }}
                    placeholder="Add a new movie..."
                    className="bg-slate-900/60 border border-white/10 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-violet-500/50 transition-all placeholder:text-slate-600 w-48 md:w-64"
                  />
                  <button
                    type="submit"
                    disabled={addingMovie || !newMovieName.trim()}
                    className="p-2.5 bg-white/5 hover:bg-white/10 text-white rounded-xl transition-colors disabled:opacity-50 border border-white/5"
                  >
                    {addingMovie ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  </button>
                </form>
                {addError && (
                  <span className="text-red-400 text-xs font-medium px-1 max-w-[260px] text-right">{addError}</span>
                )}
              </div>
            </div>

            {movies.length === 0 && !addingMovie ? (
              <div className="h-64 border-2 border-dashed border-slate-800 rounded-3xl flex flex-col items-center justify-center text-slate-500 gap-4">
                <Film className="w-8 h-8 opacity-50" />
                <p className="font-medium text-sm">Add your first favorite movie to begin.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6 auto-rows-fr">
                {/* Optimistic Skeleton Loader */}
                {addingMovie && (
                  <div className="relative overflow-hidden rounded-xl bg-slate-800/40 aspect-[2/3] animate-pulse border border-white/10 flex flex-col items-center justify-center shadow-lg">
                    <Loader2 className="w-6 h-6 text-slate-500 animate-spin mb-3" />
                    <span className="text-xs font-semibold text-slate-500">Fetching Poster...</span>
                  </div>
                )}
                {movies.map((movie) => {
                  const isSelected = selectedMovieId === movie.id;
                  
                  return (
                    <div
                      key={movie.id}
                      onClick={() => setSelectedMovieId(movie.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          setSelectedMovieId(movie.id);
                        }
                      }}
                      className={`
                        relative group overflow-hidden h-64 bg-cover bg-center rounded-xl shadow-lg cursor-pointer
                        ${isSelected ? "ring-2 ring-violet-500 ring-offset-4 ring-offset-[#0a0f1c]" : ""}
                      `}
                      style={{
                        backgroundImage: movie.posterUrl
                          ? `url(${movie.posterUrl})`
                          : undefined
                      }}
                    >
                      {/* Badge for Primary Favorite */}
                      {movie.id === primaryFavoriteMovieId && (
                        <div className="absolute top-3 left-3 bg-violet-600/90 backdrop-blur border border-violet-400/50 text-white text-[10px] uppercase font-black px-2 py-1 rounded-md shadow-lg z-10 tracking-widest">
                          Primary Favorite
                        </div>
                      )}

                      {/* Fallback gradient if posterUrl is null */}
                      {!movie.posterUrl && (
                        <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-indigo-950 flex items-center justify-center">
                          <span className="text-4xl font-black text-white/10">
                            {movie.name.charAt(0).toUpperCase()}
                          </span>
                        </div>
                      )}
                      
                      {/* Gradient Overlay for Title */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent"></div>
                      
                      <div className="absolute bottom-3 left-3">
                        <h3 className="text-white font-bold leading-tight line-clamp-2 drop-shadow-md">
                          {movie.name}
                        </h3>
                      </div>

                      {/* Delete Button (Visible on Hover) */}
                      <button
                        onClick={(e) => handleDeleteMovie(e, movie.id)}
                        className="absolute top-3 right-3 p-2 bg-black/50 hover:bg-red-500/80 backdrop-blur-sm text-white/50 hover:text-white rounded-xl transition-all opacity-0 group-hover:opacity-100 disabled:opacity-0 z-20"
                        title="Remove movie"
                        aria-label="Remove movie"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Fact Generation Panel */}
          <div className="sticky top-8">
            <section className="bg-slate-900/40 backdrop-blur-3xl border border-white/5 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
              <div className="absolute -top-32 -right-32 w-64 h-64 bg-violet-600/10 rounded-full blur-[80px] pointer-events-none" />
              
              <div className="relative z-10 flex flex-col gap-6">
                
                {/* Header / CTA */}
                <div className="flex flex-col gap-4 border-b border-white/5 pb-6">
                  <div className="flex justify-between items-start">
                    <h2 className="text-xl font-bold text-white tracking-tight">
                      {selectedMovie ? `Fun fact about ${selectedMovie.name}` : "Cinematic Facts"}
                    </h2>
                    
                    {/* Status Badges */}
                    {activeFactState?.isCached === true && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20 text-[10px] uppercase font-bold tracking-widest shadow-inner">
                        ⚡ Cached
                      </span>
                    )}
                    {activeFactState?.isCached === false && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] uppercase font-bold tracking-widest shadow-inner">
                        ✨ New
                      </span>
                    )}
                  </div>
                  
                  <button
                    onClick={handleGenerateFact}
                    disabled={!selectedMovieId || activeFactState?.loading}
                    className="w-full flex items-center justify-center gap-2 px-6 py-3.5 bg-white text-black hover:bg-slate-200 disabled:bg-slate-800 disabled:text-slate-500 text-sm font-bold rounded-xl transition-all shadow-[0_0_20px_rgba(255,255,255,0.1)] hover:shadow-[0_0_30px_rgba(255,255,255,0.2)] disabled:shadow-none active:scale-[0.98]"
                  >
                    {activeFactState?.loading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Generate Fact
                      </>
                    )}
                  </button>
                </div>

                {/* Fact Display Area */}
                <div className="min-h-[160px] bg-black/20 border border-white/5 rounded-2xl p-6 shadow-inner flex flex-col justify-center relative">
                  {activeFactState?.loading ? (
                    <div className="flex flex-col items-center justify-center text-slate-500 gap-4">
                       <Loader2 className="w-6 h-6 animate-spin text-white" />
                       <span className="text-sm font-medium animate-pulse">Running concurrency checks...</span>
                    </div>
                  ) : activeFactState?.error ? (
                    <div className="flex items-start gap-3 justify-center text-red-400">
                      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                      <p className="text-sm leading-relaxed">{activeFactState.error}</p>
                    </div>
                  ) : activeFactState?.fact ? (
                    <p className="text-lg text-slate-200 leading-relaxed font-serif tracking-tight">
                      "{activeFactState.fact}"
                    </p>
                  ) : (
                    <div className="flex flex-col items-center text-slate-500 gap-2">
                       <Sparkles className="w-6 h-6 opacity-30 mb-1" />
                       <p className="text-center text-sm font-medium">
                         {selectedMovie 
                           ? "Select a movie and generate your first fun fact."
                           : "Select a movie to explore its history."}
                       </p>
                    </div>
                  )}
                </div>

                {/* Footer metadata */}
                {(activeFactState?.warning || activeFactState?.fact) && (
                  <div className="flex flex-col gap-3 pt-2">
                    {activeFactState?.warning && (
                      <div className="flex items-start gap-2 p-3 text-xs font-medium text-amber-500/90 bg-amber-500/10 border border-amber-500/20 rounded-xl">
                        <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                        <span className="leading-relaxed">Showing cached fallback — {activeFactState.warning}</span>
                      </div>
                    )}

                    {activeFactState?.lastUpdated && (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 self-end">
                        <Clock className="w-3.5 h-3.5" />
                        Last updated {timeAgo || "just now"}
                      </div>
                    )}
                  </div>
                )}
                
              </div>
            </section>

          </div>
        </div>

      </div>
    </div>
  );
}
