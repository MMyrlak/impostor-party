import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Smartphone, Wifi, X } from "lucide-react";
import { api } from "./api";
import MultiDevice from "./components/MultiDevice";
import PassAndPlay from "./components/PassAndPlay";

const MODE_KEY = "impostor_mode";

export default function App() {
  const [mode, setMode] = useState(
    () => localStorage.getItem(MODE_KEY) || "pass-and-play"
  );
  const [categories, setCategories] = useState([]);
  const [error, setError] = useState("");
  const [isGameActive, setIsGameActive] = useState(false);
  const [isRoundPlaying, setIsRoundPlaying] = useState(false);

  const handleError = useCallback((msg) => {
    setError(msg || "Wystąpił nieoczekiwany błąd.");
  }, []);

  useEffect(() => {
    api
      .getCategories()
      .then((data) => setCategories(data.categories || []))
      .catch(() => {
        // Categories will retry or remain empty if backend is unreachable
      });
  }, []);

  useEffect(() => {
    if (!isGameActive) return;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isGameActive]);

  const switchMode = (nextMode) => {
    if (nextMode === mode) return;
    if (isGameActive) {
      const ok = window.confirm(
        "Gra lub pokój jest obecnie aktywny. Czy na pewno chcesz zmienić tryb?"
      );
      if (!ok) return;
    }
    setError("");
    setIsGameActive(false);
    setIsRoundPlaying(false);
    setMode(nextMode);
    localStorage.setItem(MODE_KEY, nextMode);
  };

  return (
    <div className="relative min-h-screen bg-[#05070e] text-slate-100 overflow-hidden">
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-36 -left-24 w-96 h-96 rounded-full bg-violet-600/20 blur-[120px]" />
        <div className="absolute top-1/3 -right-28 w-96 h-96 rounded-full bg-cyan-500/15 blur-[130px]" />
        <div className="absolute -bottom-36 left-1/3 w-96 h-96 rounded-full bg-fuchsia-600/10 blur-[130px]" />
      </div>

      <div className="relative z-10 max-w-2xl mx-auto px-4 py-6 sm:py-10 space-y-6">
        <header className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[11px] uppercase tracking-[0.2em] text-cyan-300">
            Gra imprezowa
          </div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight bg-gradient-to-r from-white via-cyan-200 to-violet-300 bg-clip-text text-transparent">
            IMPOSTOR
          </h1>

          {!isRoundPlaying && (
            <div className="glass-card p-1.5 rounded-2xl inline-grid grid-cols-2 gap-1.5 w-full max-w-md">
              <button
                type="button"
                onClick={() => switchMode("pass-and-play")}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-semibold transition ${
                  mode === "pass-and-play"
                    ? "bg-gradient-to-r from-violet-600/80 to-cyan-500/80 text-white shadow-[0_0_20px_rgba(34,211,238,0.25)]"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Smartphone className="w-4 h-4" />
                Jeden telefon
              </button>
              <button
                type="button"
                onClick={() => switchMode("multi-device")}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-sm font-semibold transition ${
                  mode === "multi-device"
                    ? "bg-gradient-to-r from-violet-600/80 to-cyan-500/80 text-white shadow-[0_0_20px_rgba(34,211,238,0.25)]"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Wifi className="w-4 h-4" />
                Multi-Device
              </button>
            </div>
          )}
        </header>

        {error && (
          <div className="glass-card rounded-2xl p-4 border-rose-500/40 bg-rose-950/35 flex items-start justify-between gap-3 text-sm text-rose-100">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError("")}
              className="text-rose-300 hover:text-white"
              aria-label="Zamknij błąd"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <main>
          {mode === "pass-and-play" ? (
            <PassAndPlay
              categories={categories}
              onError={handleError}
              onActiveChange={setIsGameActive}
              onPlayingChange={setIsRoundPlaying}
            />
          ) : (
            <MultiDevice
              categories={categories}
              onError={handleError}
              onActiveChange={setIsGameActive}
              onPlayingChange={setIsRoundPlaying}
            />
          )}
        </main>
      </div>
    </div>
  );
}
