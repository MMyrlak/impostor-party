import { Eye, Flame, ShieldAlert, Sliders, Tag, Users } from "lucide-react";

function ToggleRow({
  icon: Icon,
  label,
  description,
  checked,
  onChange,
  disabled,
  accent = "neon",
}) {
  const checkedTrackClass =
    accent === "amber"
      ? "bg-gradient-to-r from-amber-500 to-orange-500 border-amber-400/60 shadow-[0_0_16px_rgba(245,158,11,0.45)]"
      : "bg-gradient-to-r from-violet-600 to-cyan-500 border-cyan-400/60 shadow-[0_0_16px_rgba(34,211,238,0.4)]";

  const iconColorClass =
    accent === "amber" ? "text-amber-400" : "text-violet-400";

  return (
    <label
      className={`flex items-center justify-between gap-4 p-3.5 rounded-xl border border-white/10 bg-slate-950/45 select-none ${
        disabled
          ? "opacity-60 cursor-not-allowed"
          : "cursor-pointer hover:border-white/20 hover:bg-slate-900/60"
      } transition`}
    >
      <div className="flex items-start gap-3">
        <Icon className={`w-5 h-5 ${iconColorClass} mt-0.5 shrink-0`} />
        <div>
          <div className="text-sm font-medium text-slate-100">{label}</div>
          {description && (
            <div className="text-xs text-slate-400 mt-0.5">{description}</div>
          )}
        </div>
      </div>

      <span className="relative inline-flex items-center shrink-0">
        <input
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="sr-only"
        />
        <span
          className={`w-12 h-7 rounded-full border p-0.5 flex items-center transition-all duration-200 ${
            checked
              ? checkedTrackClass
              : "bg-slate-800/90 border-white/10"
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform duration-200 ${
              checked ? "translate-x-5" : "translate-x-0.5"
            }`}
          />
        </span>
      </span>
    </label>
  );
}

export default function GameSettingsForm({
  settings,
  categories,
  playerCount,
  onChange,
  disabled = false,
}) {
  const maxImpostors = Math.max(1, playerCount - 1);
  const clampedImpostors = Math.min(settings.impostor_count, maxImpostors);

  const update = (patch) => {
    onChange({ ...settings, ...patch });
  };

  return (
    <div className="glass-card rounded-2xl p-5 space-y-4">
      <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-cyan-300">
        <Sliders className="w-4 h-4" />
        Ustawienia gry
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl border border-white/10 bg-slate-950/45 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Users className="w-5 h-5 text-rose-400" />
            <div>
              <div className="text-sm font-medium text-slate-100">Impostorzy</div>
              <div className="text-xs text-slate-400">Maks. {maxImpostors}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabled || clampedImpostors <= 1}
              onClick={() => update({ impostor_count: Math.max(1, clampedImpostors - 1) })}
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 font-bold"
            >
              -
            </button>
            <span className="w-6 text-center font-bold text-slate-100">
              {clampedImpostors}
            </span>
            <button
              type="button"
              disabled={disabled || clampedImpostors >= maxImpostors}
              onClick={() =>
                update({ impostor_count: Math.min(maxImpostors, clampedImpostors + 1) })
              }
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-40 font-bold"
            >
              +
            </button>
          </div>
        </div>

        <div className="p-3.5 rounded-xl border border-white/10 bg-slate-950/45 flex flex-col justify-center">
          <label className="flex items-center gap-2 text-xs text-slate-400 mb-1.5">
            <Tag className="w-3.5 h-3.5 text-cyan-400" />
            Kategoria haseł
          </label>
          <select
            disabled={disabled}
            value={settings.selected_category}
            onChange={(e) => update({ selected_category: e.target.value })}
            className="bg-slate-900 border border-white/15 rounded-lg px-3 py-1.5 text-sm text-slate-100 focus:outline-none focus:border-cyan-400/60"
          >
            <option value="Wszystkie">Wszystkie kategorie</option>
            {categories.map((cat) => (
              <option key={cat.name} value={cat.name}>
                {cat.name} ({cat.count})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2.5">
        <ToggleRow
          icon={Eye}
          label="Pokaż kategorię Impostorowi"
          description="Impostor widzi nazwę kategorii jako podpowiedź do blefowania."
          checked={settings.show_category_to_impostor}
          disabled={disabled}
          onChange={(val) => update({ show_category_to_impostor: val })}
        />
        <ToggleRow
          icon={ShieldAlert}
          label="Bez powtórki Impostora z rzędu"
          description="Wyklucza Impostorów z poprzedniej rundy w kolejnym losowaniu."
          checked={settings.prevent_consecutive_impostor}
          disabled={disabled}
          onChange={(val) => update({ prevent_consecutive_impostor: val })}
        />
        <ToggleRow
          icon={Flame}
          label="Tryb Chaos"
          description="~12% szans na rundę, w której WSZYSCY gracze są Impostorami!"
          checked={settings.chaos_mode}
          disabled={disabled}
          accent="amber"
          onChange={(val) => update({ chaos_mode: val })}
        />
      </div>
    </div>
  );
}
