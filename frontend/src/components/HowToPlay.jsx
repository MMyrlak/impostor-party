import { useState } from "react";
import { ChevronDown, ChevronUp, HelpCircle } from "lucide-react";

export default function HowToPlay({ defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="glass-card rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-white/5 transition"
      >
        <span className="flex items-center gap-2.5 font-semibold text-slate-100">
          <HelpCircle className="w-5 h-5 text-cyan-400" />
          Jak grać?
        </span>
        {open ? (
          <ChevronUp className="w-5 h-5 text-slate-400" />
        ) : (
          <ChevronDown className="w-5 h-5 text-slate-400" />
        )}
      </button>

      {open && (
        <div className="px-5 pb-4 pt-1 text-sm text-slate-300 space-y-2 border-t border-white/10">
          <p>
            <span className="text-emerald-400 font-semibold">Śledczy</span> znają
            tajne hasło oraz jego kategorię.
          </p>
          <p>
            <span className="text-rose-400 font-semibold">Impostor</span> zawsze
            wie, że jest Impostorem (opcjonalnie widzi tylko kategorię jako
            podpowiedź).
          </p>
          <p>
            Osoba wylosowana na start podaje pierwsze{" "}
            <span className="text-cyan-300 font-medium">skojarzenie</span>{" "}
            związane z hasłem, a kolejni gracze mówią swoje — tak, aby nie
            zdradzić słowa wprost.
          </p>
          <p>
            Po rundzie skojarzeń przedyskutujcie podejrzanych i zagłosujcie na
            żywo. Gra nie zdradza ról na końcu — od razu przechodzicie do
            kolejnej rundy!
          </p>
        </div>
      )}
    </div>
  );
}
