import { Eye, EyeOff, ShieldCheck, Skull } from "lucide-react";

export default function RoleCard({
  revealed,
  onToggleReveal,
  role,
  word,
  category,
  playerName,
  hintText,
}) {
  const isImpostor = role === "impostor";

  if (!revealed) {
    return (
      <button
        type="button"
        onClick={onToggleReveal}
        className="w-full glass-card rounded-3xl p-8 text-center border-cyan-400/30 hover:border-cyan-400/60 shadow-[0_0_40px_rgba(34,211,238,0.12)] transition group"
      >
        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/25 to-cyan-500/25 border border-cyan-400/30 flex items-center justify-center mb-4 group-hover:scale-105 transition">
          <Eye className="w-8 h-8 text-cyan-300" />
        </div>
        {playerName && (
          <div className="text-xs uppercase tracking-widest text-cyan-300/80 font-semibold mb-1">
            Tura gracza
          </div>
        )}
        <h3 className="font-display text-2xl font-bold text-white mb-2">
          {playerName || "Twoja karta roli"}
        </h3>
        <p className="text-sm text-slate-400">
          {hintText || "Dotknij, aby odkryć swoją rolę i hasło"}
        </p>
      </button>
    );
  }

  return (
    <div
      onClick={onToggleReveal}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onToggleReveal();
        }
      }}
      className={`w-full rounded-3xl p-7 text-center backdrop-blur-xl border transition cursor-pointer ${
        isImpostor
          ? "bg-rose-950/45 border-rose-500/50 shadow-[0_0_45px_rgba(244,63,94,0.22)]"
          : "bg-emerald-950/40 border-emerald-500/50 shadow-[0_0_45px_rgba(16,185,129,0.2)]"
      }`}
    >
      <div className="flex items-center justify-between text-xs text-slate-400 mb-4">
        <span className="uppercase tracking-wider font-semibold">
          {playerName || "Twoja rola"}
        </span>
        <span className="inline-flex items-center gap-1 text-slate-300">
          <EyeOff className="w-3.5 h-3.5" />
          Dotknij, aby zakryć
        </span>
      </div>

      {isImpostor ? (
        <div className="space-y-3 py-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center">
            <Skull className="w-8 h-8 text-rose-400" />
          </div>
          <div className="font-display text-3xl font-bold tracking-wide text-rose-400">
            IMPOSTOR
          </div>
          <p className="text-sm text-rose-200/80">
            Nie znasz hasła. Słuchaj skojarzeń i wtop się w tłum!
          </p>
          <div className="mt-4 pt-3 border-t border-rose-400/20">
            {category ? (
              <div className="text-sm text-rose-100">
                Podpowiedź kategorii:{" "}
                <span className="font-semibold text-rose-300">{category}</span>
              </div>
            ) : (
              <div className="text-xs text-rose-300/70">
                Kategoria ukryta — czysta improwizacja!
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3 py-2">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
            <ShieldCheck className="w-8 h-8 text-emerald-400" />
          </div>
          <div className="text-xs uppercase tracking-widest text-emerald-300/80 font-semibold">
            Tajne hasło
          </div>
          <div className="font-display text-3xl font-bold text-emerald-300 break-words">
            {word}
          </div>
          {category && (
            <div className="inline-block px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-xs font-medium text-emerald-200">
              Kategoria: {category}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
