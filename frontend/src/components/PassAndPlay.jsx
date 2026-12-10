import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookmarkPlus,
  Loader2,
  MessageSquare,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { api } from "../api";
import GameSettingsForm from "./GameSettingsForm";
import HowToPlay from "./HowToPlay";
import RoleCard from "./RoleCard";

const SESSION_KEY = "impostor_session_id";

function getOrCreateSessionId() {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

export default function PassAndPlay({
  categories,
  onError,
  onActiveChange,
  onPlayingChange,
}) {
  const [sessionId] = useState(getOrCreateSessionId);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [groups, setGroups] = useState([]);
  const [newPlayerName, setNewPlayerName] = useState("");
  const [newGroupName, setNewGroupName] = useState("");

  const [revealed, setRevealed] = useState(false);
  const [hasPeeked, setHasPeeked] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [sess, grpRes] = await Promise.all([
          api.getSession(sessionId),
          api.getGroups(),
        ]);
        if (!active) return;
        setSession(sess);
        setGroups(grpRes.groups || []);
      } catch (err) {
        if (active) onError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [sessionId, onError]);

  useEffect(() => {
    const isActive =
      session?.phase === "reveal" || session?.phase === "discussion";
    onActiveChange(Boolean(isActive));
    onPlayingChange?.(Boolean(isActive));
  }, [session?.phase, onActiveChange, onPlayingChange]);

  const syncSettings = async (nextSession) => {
    setSession(nextSession);
    try {
      const updated = await api.updateSessionSettings(sessionId, {
        player_names: nextSession.player_names,
        impostor_count: nextSession.impostor_count,
        selected_category: nextSession.selected_category,
        show_category_to_impostor: nextSession.show_category_to_impostor,
        prevent_consecutive_impostor: nextSession.prevent_consecutive_impostor,
        chaos_mode: nextSession.chaos_mode,
      });
      setSession(updated);
    } catch (err) {
      onError(err.message);
    }
  };

  const handleAddPlayer = (e) => {
    e.preventDefault();
    const trimmed = newPlayerName.trim();
    if (!trimmed || !session) return;
    if (session.player_names.includes(trimmed)) {
      onError("Gracz o takim imieniu już jest na liście.");
      return;
    }
    setNewPlayerName("");
    syncSettings({
      ...session,
      player_names: [...session.player_names, trimmed],
    });
  };

  const handleRemovePlayer = (index) => {
    if (!session || session.player_names.length <= 1) return;
    const nextPlayers = session.player_names.filter((_, i) => i !== index);
    syncSettings({
      ...session,
      player_names: nextPlayers,
      impostor_count: Math.min(
        session.impostor_count,
        Math.max(1, nextPlayers.length - 1)
      ),
    });
  };

  const handleSaveGroup = async (e) => {
    e.preventDefault();
    const name = newGroupName.trim();
    if (!name || !session?.player_names.length) return;
    setBusy(true);
    try {
      await api.saveGroup(name, session.player_names);
      const grpRes = await api.getGroups();
      setGroups(grpRes.groups || []);
      setNewGroupName("");
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLoadGroup = (group) => {
    if (!session) return;
    syncSettings({
      ...session,
      player_names: group.player_names,
      impostor_count: Math.min(
        session.impostor_count,
        Math.max(1, group.player_names.length - 1)
      ),
    });
  };

  const handleDeleteGroup = async (e, groupId) => {
    e.stopPropagation();
    try {
      await api.deleteGroup(groupId);
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
    } catch (err) {
      onError(err.message);
    }
  };

  const handleStartRound = async () => {
    if (!session) return;
    setBusy(true);
    try {
      await api.updateSessionSettings(sessionId, {
        player_names: session.player_names,
        impostor_count: session.impostor_count,
        selected_category: session.selected_category,
        show_category_to_impostor: session.show_category_to_impostor,
        prevent_consecutive_impostor: session.prevent_consecutive_impostor,
        chaos_mode: session.chaos_mode,
      });
      const updated = await api.startSessionRound(sessionId);
      setSession(updated);
      setRevealed(false);
      setHasPeeked(false);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleAdvance = async () => {
    setBusy(true);
    try {
      const updated = await api.advanceSession(sessionId);
      setSession(updated);
      setRevealed(false);
      setHasPeeked(false);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleBackToSetup = async () => {
    setBusy(true);
    try {
      const updated = await api.backSessionToSetup(sessionId);
      setSession(updated);
      setRevealed(false);
      setHasPeeked(false);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading || !session) {
    return (
      <div className="glass-card rounded-2xl p-10 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
        <span className="text-sm">Wczytywanie sesji gry...</span>
      </div>
    );
  }

  if (session.phase === "reveal") {
    const idx = session.current_player_index;
    const playerName = session.player_names[idx] || `Gracz ${idx + 1}`;
    const role = session.roles[String(idx)] || "civilian";
    const isImpostor = role === "impostor";
    const visibleCategory =
      !isImpostor || session.show_category_to_impostor
        ? session.secret_category
        : null;
    const isLast = idx + 1 >= session.player_names.length;

    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between text-xs text-slate-400 px-1">
          <span>
            Gracz{" "}
            <strong className="text-cyan-300">{idx + 1}</strong> z{" "}
            {session.player_names.length}
          </span>
          <button
            type="button"
            onClick={handleBackToSetup}
            disabled={busy}
            className="text-slate-400 hover:text-rose-300 transition"
          >
            Przerwij rundę
          </button>
        </div>

        <RoleCard
          revealed={revealed}
          onToggleReveal={() => {
            setRevealed((prev) => !prev);
            setHasPeeked(true);
          }}
          role={role}
          word={isImpostor ? null : session.secret_word}
          category={visibleCategory}
          playerName={playerName}
          hintText="Upewnij się, że nikt nie patrzy na ekran, i dotknij karty"
        />

        <button
          type="button"
          disabled={!hasPeeked || busy}
          onClick={handleAdvance}
          className="btn-primary w-full py-3.5 text-base"
        >
          {busy ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <ArrowRight className="w-5 h-5" />
          )}
          {isLast ? "Zakończ odkrywanie ról" : "Ukryj i przekaż dalej"}
        </button>
      </div>
    );
  }

  if (session.phase === "discussion") {
    const starterName =
      session.player_names[session.starter_player_index] ||
      session.player_names[0];

    return (
      <div className="space-y-5">
        <div className="glass-card rounded-3xl p-7 text-center space-y-5 border-violet-400/25">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-br from-violet-500/25 to-cyan-500/25 border border-violet-400/30 flex items-center justify-center">
            <MessageSquare className="w-8 h-8 text-cyan-300" />
          </div>

          <div className="space-y-1">
            <div className="text-xs uppercase tracking-widest text-violet-300 font-semibold">
              Czas na skojarzenia!
            </div>
            <h2 className="font-display text-2xl font-bold text-white">
              Wszyscy znają swoje role
            </h2>
          </div>

          <div className="rounded-2xl bg-slate-950/70 border border-cyan-400/30 p-5 space-y-1">
            <div className="text-xs text-slate-400 uppercase tracking-wider">
              Skojarzenia zaczyna
            </div>
            <div className="font-display text-3xl font-bold text-cyan-300 flex items-center justify-center gap-2">
              <Sparkles className="w-6 h-6 text-violet-400" />
              {starterName}
            </div>
          </div>

          <p className="text-sm text-slate-400">
            Podawajcie po jednym skojarzeniu zgodnie z ruchem wskazówek zegara.
            Po dyskusji zagłosujcie na żywo, kto jest Impostorem!
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleStartRound}
            className="btn-primary py-3.5"
          >
            {busy ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <RotateCcw className="w-5 h-5" />
            )}
            Kolejna runda
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleBackToSetup}
            className="btn-secondary py-3.5"
          >
            <Settings className="w-5 h-5" />
            Wróć do ustawień
          </button>
        </div>
      </div>
    );
  }

  const canStart = session.player_names.length >= 3;

  return (
    <div className="space-y-5">
      <HowToPlay />

      <div className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-cyan-300">
            <Users className="w-4 h-4" />
            Gracze ({session.player_names.length})
          </div>
          {!canStart && (
            <span className="text-xs text-amber-300">Minimum 3 graczy</span>
          )}
        </div>

        {groups.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs text-slate-400">Zapisane ekipy:</div>
            <div className="flex flex-wrap gap-2">
              {groups.map((grp) => (
                <div
                  key={grp.id}
                  onClick={() => handleLoadGroup(grp)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleLoadGroup(grp);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-violet-500/15 border border-violet-400/30 text-xs font-medium text-violet-200 hover:bg-violet-500/25 cursor-pointer transition"
                >
                  <span>
                    {grp.name} ({grp.player_names.length})
                  </span>
                  <button
                    type="button"
                    aria-label={`Usuń ekipę ${grp.name}`}
                    onClick={(e) => handleDeleteGroup(e, grp.id)}
                    className="p-0.5 rounded-full hover:bg-rose-500/30 text-violet-300 hover:text-rose-200 transition"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleAddPlayer} className="flex gap-2">
          <input
            type="text"
            value={newPlayerName}
            onChange={(e) => setNewPlayerName(e.target.value)}
            placeholder="Imię gracza..."
            maxLength={30}
            className="glass-input flex-1 text-sm"
          />
          <button type="submit" className="btn-secondary shrink-0">
            <UserPlus className="w-4 h-4" />
            Dodaj
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {session.player_names.map((name, idx) => (
            <div
              key={`${name}-${idx}`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-sm text-slate-100"
            >
              <span>{name}</span>
              <button
                type="button"
                disabled={session.player_names.length <= 1}
                onClick={() => handleRemovePlayer(idx)}
                className="text-slate-400 hover:text-rose-400 disabled:opacity-30 transition"
                aria-label={`Usuń ${name}`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={handleSaveGroup}
          className="pt-2 border-t border-white/10 flex gap-2"
        >
          <input
            type="text"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="Nazwa ekipy do zapisu..."
            maxLength={40}
            className="glass-input flex-1 text-xs py-2"
          />
          <button
            type="submit"
            disabled={busy || !newGroupName.trim()}
            className="btn-secondary text-xs py-2 shrink-0"
          >
            <BookmarkPlus className="w-4 h-4 text-violet-300" />
            Zapisz ekipę
          </button>
        </form>
      </div>

      <GameSettingsForm
        settings={session}
        categories={categories}
        playerCount={session.player_names.length}
        onChange={syncSettings}
      />

      <button
        type="button"
        disabled={!canStart || busy}
        onClick={handleStartRound}
        className="btn-primary w-full py-4 text-base"
      >
        {busy ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : (
          <Play className="w-5 h-5" />
        )}
        Rozpocznij rundę
      </button>
    </div>
  );
}
