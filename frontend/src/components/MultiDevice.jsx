import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Crown,
  DoorOpen,
  Loader2,
  LogIn,
  Play,
  PlusCircle,
  Settings,
  Sparkles,
  Users,
} from "lucide-react";
import { api } from "../api";
import GameSettingsForm from "./GameSettingsForm";
import HowToPlay from "./HowToPlay";
import RoleCard from "./RoleCard";

const PLAYER_ID_KEY = "impostor_player_id";
const PLAYER_NAME_KEY = "impostor_player_name";
const ROOM_CODE_KEY = "impostor_room_code";

function getOrCreatePlayerId() {
  let id = localStorage.getItem(PLAYER_ID_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(PLAYER_ID_KEY, id);
  }
  return id;
}

export default function MultiDevice({
  categories,
  onError,
  onActiveChange,
  onPlayingChange,
}) {
  const [playerId] = useState(getOrCreatePlayerId);
  const [playerName, setPlayerName] = useState(
    () => localStorage.getItem(PLAYER_NAME_KEY) || ""
  );
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(() =>
    Boolean(localStorage.getItem(ROOM_CODE_KEY))
  );
  const [busy, setBusy] = useState(false);

  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const lastRoundRef = useRef(0);

  const applyRoomUpdate = useCallback((nextRoom) => {
    if (!nextRoom) {
      setRoom(null);
      localStorage.removeItem(ROOM_CODE_KEY);
      lastRoundRef.current = 0;
      return;
    }
    if (nextRoom.round_number !== lastRoundRef.current) {
      setRevealed(false);
      lastRoundRef.current = nextRoom.round_number;
    }
    setRoom(nextRoom);
    localStorage.setItem(ROOM_CODE_KEY, nextRoom.room_code);
  }, []);

  useEffect(() => {
    const savedCode = localStorage.getItem(ROOM_CODE_KEY);
    if (!savedCode) {
      setLoading(false);
      return;
    }

    let active = true;
    api
      .getRoom(savedCode, playerId)
      .then((data) => {
        if (active) applyRoomUpdate(data);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 404) {
          localStorage.removeItem(ROOM_CODE_KEY);
        } else {
          onError(err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [playerId, applyRoomUpdate, onError]);

  useEffect(() => {
    onActiveChange(Boolean(room));
    onPlayingChange?.(room?.phase === "playing");
  }, [room, onActiveChange, onPlayingChange]);

  useEffect(() => {
    if (!room?.room_code) return;
    const intervalId = setInterval(async () => {
      try {
        const latest = await api.getRoom(room.room_code, playerId);
        applyRoomUpdate(latest);
      } catch (err) {
        if (err.status === 404) {
          applyRoomUpdate(null);
          onError("Pokój został zamknięty lub zostałeś z niego usunięty.");
        }
      }
    }, 2000);

    return () => clearInterval(intervalId);
  }, [room?.room_code, playerId, applyRoomUpdate, onError]);

  const persistName = (name) => {
    setPlayerName(name);
    localStorage.setItem(PLAYER_NAME_KEY, name);
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    const trimmed = playerName.trim();
    if (!trimmed) {
      onError("Podaj swój nick przed utworzeniem pokoju.");
      return;
    }
    persistName(trimmed);
    setBusy(true);
    try {
      const created = await api.createRoom(playerId, trimmed);
      applyRoomUpdate(created);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleJoinRoom = async (e) => {
    e.preventDefault();
    const trimmedName = playerName.trim();
    const trimmedCode = roomCodeInput.trim().toUpperCase();
    if (!trimmedName) {
      onError("Podaj swój nick przed dołączeniem.");
      return;
    }
    if (!trimmedCode) {
      onError("Wpisz kod pokoju.");
      return;
    }
    persistName(trimmedName);
    setBusy(true);
    try {
      const joined = await api.joinRoom(trimmedCode, playerId, trimmedName);
      applyRoomUpdate(joined);
      setRoomCodeInput("");
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSettingsChange = async (nextSettings) => {
    if (!room) return;
    setRoom({ ...room, ...nextSettings });
    try {
      const updated = await api.updateRoomSettings(room.room_code, {
        player_id: playerId,
        impostor_count: nextSettings.impostor_count,
        selected_category: nextSettings.selected_category,
        show_category_to_impostor: nextSettings.show_category_to_impostor,
        prevent_consecutive_impostor: nextSettings.prevent_consecutive_impostor,
        chaos_mode: nextSettings.chaos_mode,
      });
      applyRoomUpdate(updated);
    } catch (err) {
      onError(err.message);
    }
  };

  const handleStartGame = async () => {
    if (!room) return;
    setBusy(true);
    try {
      const updated = await api.startRoom(room.room_code, playerId);
      applyRoomUpdate(updated);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleToggleReady = async () => {
    if (!room) return;
    setBusy(true);
    try {
      const updated = await api.toggleRoomReady(room.room_code, playerId);
      applyRoomUpdate(updated);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleBackToLobby = async () => {
    if (!room) return;
    setBusy(true);
    try {
      const updated = await api.roomToLobby(room.room_code, playerId);
      applyRoomUpdate(updated);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveConfirmed = async () => {
    if (!room) return;
    setBusy(true);
    try {
      await api.leaveRoom(room.room_code, playerId);
      applyRoomUpdate(null);
      setConfirmLeave(false);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyCode = async () => {
    if (!room?.room_code) return;
    try {
      await navigator.clipboard.writeText(room.room_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onError("Nie udało się skopiować kodu.");
    }
  };

  if (loading) {
    return (
      <div className="glass-card rounded-2xl p-10 flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="w-7 h-7 animate-spin text-cyan-400" />
        <span className="text-sm">Odtwarzanie połączenia z pokojem...</span>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="space-y-5">
        <HowToPlay />

        <div className="glass-card rounded-2xl p-6 space-y-5">
          <div>
            <label className="block text-xs uppercase tracking-wider text-slate-400 mb-2">
              Twój nick w grze
            </label>
            <input
              type="text"
              value={playerName}
              onChange={(e) => persistName(e.target.value)}
              placeholder="Np. Kuba, Ania..."
              maxLength={30}
              className="glass-input w-full"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <form
              onSubmit={handleCreateRoom}
              className="p-4 rounded-2xl bg-slate-950/60 border border-violet-500/25 flex flex-col justify-between gap-4"
            >
              <div>
                <h3 className="font-display font-bold text-lg text-white">
                  Nowy pokój
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Zostań hostem, ustaw zasady i wyślij kod znajomym.
                </p>
              </div>
              <button
                type="submit"
                disabled={busy || !playerName.trim()}
                className="btn-primary w-full"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <PlusCircle className="w-4 h-4" />
                )}
                Utwórz pokój
              </button>
            </form>

            <form
              onSubmit={handleJoinRoom}
              className="p-4 rounded-2xl bg-slate-950/60 border border-cyan-500/25 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="font-display font-bold text-lg text-white">
                  Dołącz kodem
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Wpisz 5-znakowy kod od hosta.
                </p>
              </div>
              <input
                type="text"
                value={roomCodeInput}
                onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                placeholder="KOD POKOJU"
                maxLength={8}
                className="glass-input text-center font-display tracking-[0.25em] uppercase text-lg"
              />
              <button
                type="submit"
                disabled={busy || !playerName.trim() || !roomCodeInput.trim()}
                className="btn-secondary w-full border-cyan-400/35 hover:bg-cyan-500/15"
              >
                <LogIn className="w-4 h-4 text-cyan-300" />
                Dołącz do gry
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const isHost = room.host_player_id === playerId;
  const isReady = room.ready_player_ids.includes(playerId);

  return (
    <div className="space-y-5">
      <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-slate-400">
              Kod pokoju
            </div>
            <div className="font-display text-2xl font-bold tracking-[0.2em] text-cyan-300">
              {room.room_code}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="btn-secondary px-3 py-2 text-xs"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Skopiowano
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Kopiuj
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setConfirmLeave(true)}
          className="btn-danger px-3.5 py-2 text-xs"
        >
          <DoorOpen className="w-4 h-4" />
          Opuść pokój
        </button>
      </div>

      {confirmLeave && (
        <div className="glass-card rounded-2xl p-4 border-rose-500/40 bg-rose-950/30 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-sm text-rose-100">
            Czy na pewno chcesz opuścić pokój <strong>{room.room_code}</strong>?
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmLeave(false)}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              Anuluj
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleLeaveConfirmed}
              className="btn-danger px-3 py-1.5 text-xs"
            >
              Tak, opuść
            </button>
          </div>
        </div>
      )}

      {room.phase === "playing" ? (
        <div className="space-y-5">
          <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 border-violet-400/25">
            <div className="text-xs uppercase tracking-wider text-violet-300 font-semibold">
              Runda #{room.round_number}
            </div>
            <div className="flex items-center gap-2 text-sm text-slate-200">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              Skojarzenia zaczyna:{" "}
              <strong className="text-cyan-300">
                {room.starter_player_name || "—"}
              </strong>
            </div>
          </div>

          <RoleCard
            revealed={revealed}
            onToggleReveal={() => setRevealed((prev) => !prev)}
            role={room.my_role}
            word={room.my_word}
            category={room.my_category}
            hintText="Dotknij, aby podejrzeć swoją rolę (zakryj, gdy ktoś patrzy)"
          />

          <div className="glass-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-200">
                Gotowość do kolejnej rundy
              </span>
              <span className="text-xs font-semibold text-cyan-300">
                {room.ready_player_ids.length} / {room.players.length}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {room.players.map((p) => {
                const playerReady = room.ready_player_ids.includes(p.id);
                return (
                  <div
                    key={p.id}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border transition ${
                      playerReady
                        ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                        : "bg-slate-950/60 border-white/10 text-slate-400"
                    }`}
                  >
                    {playerReady && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    <span>{p.name}</span>
                    {p.id === room.host_player_id && (
                      <Crown className="w-3 h-3 text-amber-400" />
                    )}
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-slate-400">
              Głosowanie odbywa się na żywo. Gdy wszyscy klikną gotowość, nowa
              runda wylosuje się automatycznie!
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={handleToggleReady}
              className={`w-full py-3.5 rounded-xl font-semibold flex items-center justify-center gap-2 transition ${
                isReady
                  ? "bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30"
                  : "btn-primary"
              }`}
            >
              {busy ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-5 h-5" />
              )}
              {isReady
                ? "Gotowy! (Kliknij, aby cofnąć)"
                : "Jestem gotowy na kolejną rundę"}
            </button>
          </div>

          {isHost && (
            <button
              type="button"
              disabled={busy}
              onClick={handleBackToLobby}
              className="btn-secondary w-full"
            >
              <Settings className="w-4 h-4" />
              Wróć do lobby (Host)
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          <HowToPlay />

          <div className="glass-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-cyan-300">
                <Users className="w-4 h-4" />
                Gracze w pokoju ({room.players.length})
              </div>
              {room.players.length < 3 && (
                <span className="text-xs text-amber-300">Minimum 3 graczy</span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-950/70 border border-white/10 text-sm text-slate-100"
                >
                  {p.id === room.host_player_id && (
                    <Crown className="w-4 h-4 text-amber-400" />
                  )}
                  <span>{p.name}</span>
                  {p.id === playerId && (
                    <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                      Ty
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <GameSettingsForm
            settings={room}
            categories={categories}
            playerCount={room.players.length}
            onChange={handleSettingsChange}
            disabled={!isHost}
          />

          {isHost ? (
            <button
              type="button"
              disabled={busy || room.players.length < 3}
              onClick={handleStartGame}
              className="btn-primary w-full py-4 text-base"
            >
              {busy ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Play className="w-5 h-5" />
              )}
              Rozpocznij grę
            </button>
          ) : (
            <div className="glass-card rounded-2xl p-4 text-center text-sm text-slate-400">
              Czekaj, aż host rozpocznie grę...
            </div>
          )}
        </div>
      )}
    </div>
  );
}
