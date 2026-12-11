import json
import random
import string
from contextlib import asynccontextmanager
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from database import db_session, init_db


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="IMPOSTOR Party Game API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Pydantic Models
# ---------------------------------------------------------------------------


class PlayerGroupCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    player_names: list[str] = Field(..., min_length=1)


class SessionSettingsUpdate(BaseModel):
    player_names: list[str] = Field(..., min_length=1)
    impostor_count: int = Field(default=1, ge=1, le=10)
    selected_category: str = Field(default="Wszystkie")
    show_category_to_impostor: bool = True
    prevent_consecutive_impostor: bool = True
    chaos_mode: bool = False


class RoomCreateRequest(BaseModel):
    player_id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1, max_length=30)


class RoomJoinRequest(BaseModel):
    room_code: str = Field(..., min_length=3, max_length=10)
    player_id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1, max_length=30)


class RoomPlayerAction(BaseModel):
    player_id: str = Field(..., min_length=1)


class RoomSettingsUpdate(BaseModel):
    player_id: str = Field(..., min_length=1)
    impostor_count: int = Field(default=1, ge=1, le=10)
    selected_category: str = Field(default="Wszystkie")
    show_category_to_impostor: bool = True
    prevent_consecutive_impostor: bool = True
    chaos_mode: bool = False


class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    words: list[str] = Field(..., min_length=1)


class CategoryRename(BaseModel):
    new_name: str = Field(..., min_length=1, max_length=60)


class WordCreate(BaseModel):
    category: str = Field(..., min_length=1, max_length=60)
    word: str = Field(..., min_length=1, max_length=80)


class WordUpdate(BaseModel):
    word: str = Field(..., min_length=1, max_length=80)
    category: Optional[str] = Field(default=None, max_length=60)


# ---------------------------------------------------------------------------
# Shared Game Helpers
# ---------------------------------------------------------------------------


def _clean_names(names: list[str]) -> list[str]:
    return [n.strip() for n in names if n.strip()]


def pick_word(
    client: Any, selected_category: str, used_words: list[str]
) -> tuple[str, str, list[str]]:
    if selected_category and selected_category != "Wszystkie":
        res = client.execute(
            "SELECT category, word FROM words WHERE category = ?",
            [selected_category],
        )
    else:
        res = client.execute("SELECT category, word FROM words")

    all_pairs = [(str(row[0]), str(row[1])) for row in res.rows]
    if not all_pairs:
        res = client.execute("SELECT category, word FROM words")
        all_pairs = [(str(row[0]), str(row[1])) for row in res.rows]

    if not all_pairs:
        raise HTTPException(status_code=500, detail="Brak haseł w bazie danych.")

    used_set = set(used_words)
    available = [pair for pair in all_pairs if pair[1] not in used_set]
    updated_used = list(used_words)

    if not available:
        scope_words = {pair[1] for pair in all_pairs}
        updated_used = [w for w in updated_used if w not in scope_words]
        available = all_pairs

    category, word = random.choice(available)
    updated_used.append(word)
    return word, category, updated_used


def assign_roles(
    player_keys: list[Any],
    impostor_count: int,
    prevent_consecutive: bool,
    last_impostors: list[Any],
    chaos_mode: bool,
) -> tuple[dict[Any, str], list[Any]]:
    if chaos_mode and random.random() < 0.12:
        roles = {key: "impostor" for key in player_keys}
        return roles, []

    effective_count = max(1, min(impostor_count, len(player_keys) - 1))

    if prevent_consecutive and last_impostors:
        last_set = set(last_impostors)
        eligible = [k for k in player_keys if k not in last_set]
        if len(eligible) >= effective_count:
            chosen = random.sample(eligible, effective_count)
        else:
            remaining_needed = effective_count - len(eligible)
            previous_pool = [k for k in player_keys if k in last_set]
            chosen = eligible + random.sample(previous_pool, remaining_needed)
    else:
        chosen = random.sample(player_keys, effective_count)

    chosen_set = set(chosen)
    roles = {
        key: ("impostor" if key in chosen_set else "civilian")
        for key in player_keys
    }
    return roles, chosen


def generate_room_code(client: Any, length: int = 5) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    for _ in range(20):
        code = "".join(random.choices(alphabet, k=length))
        exists = client.execute(
            "SELECT 1 FROM rooms WHERE room_code = ?", [code]
        )
        if not exists.rows:
            return code
    raise HTTPException(
        status_code=500, detail="Nie udało się wygenerować kodu pokoju."
    )


# ---------------------------------------------------------------------------
# Serialization Helpers
# ---------------------------------------------------------------------------


def row_to_session(row: Any) -> dict[str, Any]:
    return {
        "session_id": str(row[0]),
        "phase": str(row[1]),
        "player_names": json.loads(row[2]),
        "impostor_count": int(row[3]),
        "selected_category": str(row[4]),
        "show_category_to_impostor": bool(row[5]),
        "prevent_consecutive_impostor": bool(row[6]),
        "chaos_mode": bool(row[7]),
        "current_player_index": int(row[8]),
        "roles": json.loads(row[9]),
        "last_impostor_indices": json.loads(row[10]),
        "secret_word": str(row[11]),
        "secret_category": str(row[12]),
        "starter_player_index": int(row[13]),
        "used_words": json.loads(row[14]),
    }


def fetch_session(client: Any, session_id: str) -> Optional[dict[str, Any]]:
    res = client.execute(
        """
        SELECT session_id, phase, player_names, impostor_count,
               selected_category, show_category_to_impostor,
               prevent_consecutive_impostor, chaos_mode,
               current_player_index, roles, last_impostor_indices,
               secret_word, secret_category, starter_player_index, used_words
        FROM game_sessions
        WHERE session_id = ?
        """,
        [session_id],
    )
    if not res.rows:
        return None
    return row_to_session(res.rows[0])


def create_default_session(client: Any, session_id: str) -> dict[str, Any]:
    default_players = ["Gracz 1", "Gracz 2", "Gracz 3", "Gracz 4"]
    client.execute(
        """
        INSERT INTO game_sessions (
            session_id, phase, player_names, impostor_count,
            selected_category, show_category_to_impostor,
            prevent_consecutive_impostor, chaos_mode,
            current_player_index, roles, last_impostor_indices,
            secret_word, secret_category, starter_player_index, used_words
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            session_id,
            "setup",
            json.dumps(default_players, ensure_ascii=False),
            1,
            "Wszystkie",
            1,
            1,
            0,
            0,
            "{}",
            "[]",
            "",
            "",
            0,
            "[]",
        ],
    )
    session = fetch_session(client, session_id)
    assert session is not None
    return session


def row_to_room_raw(row: Any) -> dict[str, Any]:
    return {
        "room_code": str(row[0]),
        "host_player_id": str(row[1]),
        "phase": str(row[2]),
        "players": json.loads(row[3]),
        "impostor_count": int(row[4]),
        "selected_category": str(row[5]),
        "show_category_to_impostor": bool(row[6]),
        "prevent_consecutive_impostor": bool(row[7]),
        "chaos_mode": bool(row[8]),
        "roles": json.loads(row[9]),
        "last_impostor_ids": json.loads(row[10]),
        "secret_word": str(row[11]),
        "secret_category": str(row[12]),
        "starter_player_id": str(row[13]),
        "ready_player_ids": json.loads(row[14]),
        "round_number": int(row[15]),
        "used_words": json.loads(row[16]),
    }


def fetch_room_raw(client: Any, room_code: str) -> Optional[dict[str, Any]]:
    res = client.execute(
        """
        SELECT room_code, host_player_id, phase, players, impostor_count,
               selected_category, show_category_to_impostor,
               prevent_consecutive_impostor, chaos_mode, roles,
               last_impostor_ids, secret_word, secret_category,
               starter_player_id, ready_player_ids, round_number, used_words
        FROM rooms
        WHERE room_code = ?
        """,
        [room_code.strip().upper()],
    )
    if not res.rows:
        return None
    return row_to_room_raw(res.rows[0])


def serialize_room_for_player(
    room: dict[str, Any], player_id: Optional[str] = None
) -> dict[str, Any]:
    my_role = room["roles"].get(player_id) if player_id else None
    is_playing = room["phase"] == "playing"

    my_word: Optional[str] = None
    my_category: Optional[str] = None
    if is_playing and my_role is not None:
        if my_role == "civilian":
            my_word = room["secret_word"]
            my_category = room["secret_category"]
        elif room["show_category_to_impostor"]:
            my_category = room["secret_category"]

    starter_name = next(
        (
            p["name"]
            for p in room["players"]
            if p["id"] == room["starter_player_id"]
        ),
        None,
    )

    return {
        "room_code": room["room_code"],
        "host_player_id": room["host_player_id"],
        "phase": room["phase"],
        "players": room["players"],
        "impostor_count": room["impostor_count"],
        "selected_category": room["selected_category"],
        "show_category_to_impostor": room["show_category_to_impostor"],
        "prevent_consecutive_impostor": room["prevent_consecutive_impostor"],
        "chaos_mode": room["chaos_mode"],
        "starter_player_id": room["starter_player_id"],
        "starter_player_name": starter_name,
        "ready_player_ids": room["ready_player_ids"],
        "round_number": room["round_number"],
        "my_role": my_role,
        "my_word": my_word,
        "my_category": my_category,
    }


def start_room_round(client: Any, room: dict[str, Any]) -> dict[str, Any]:
    players = room["players"]
    if len(players) < 3:
        raise HTTPException(
            status_code=400,
            detail="Potrzeba minimum 3 graczy, aby rozpocząć rundę.",
        )

    player_ids = [p["id"] for p in players]
    word, category, updated_used = pick_word(
        client, room["selected_category"], room["used_words"]
    )
    roles, new_last_impostors = assign_roles(
        player_keys=player_ids,
        impostor_count=room["impostor_count"],
        prevent_consecutive=room["prevent_consecutive_impostor"],
        last_impostors=room["last_impostor_ids"],
        chaos_mode=room["chaos_mode"],
    )
    starter_id = random.choice(player_ids)
    new_round = room["round_number"] + 1

    client.execute(
        """
        UPDATE rooms
        SET phase = ?,
            roles = ?,
            last_impostor_ids = ?,
            secret_word = ?,
            secret_category = ?,
            starter_player_id = ?,
            ready_player_ids = ?,
            round_number = ?,
            used_words = ?
        WHERE room_code = ?
        """,
        [
            "playing",
            json.dumps(roles, ensure_ascii=False),
            json.dumps(new_last_impostors, ensure_ascii=False),
            word,
            category,
            starter_id,
            "[]",
            new_round,
            json.dumps(updated_used, ensure_ascii=False),
            room["room_code"],
        ],
    )
    updated = fetch_room_raw(client, room["room_code"])
    assert updated is not None
    return updated


# ---------------------------------------------------------------------------
# Health & Metadata Endpoints
# ---------------------------------------------------------------------------


@app.get("/")
@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "game": "IMPOSTOR"}


@app.get("/api/categories")
def get_categories() -> dict[str, Any]:
    with db_session() as client:
        res = client.execute(
            "SELECT category, COUNT(*) FROM words GROUP BY category ORDER BY category"
        )
        categories = [
            {"name": str(row[0]), "count": int(row[1])} for row in res.rows
        ]
        return {"categories": categories}


@app.post("/api/categories")
def create_category(payload: CategoryCreate) -> dict[str, Any]:
    name = payload.name.strip()
    cleaned_words = list(dict.fromkeys(_clean_names(payload.words)))
    if not name or name == "Wszystkie":
        raise HTTPException(
            status_code=400, detail="Podaj poprawną nazwę kategorii."
        )
    if not cleaned_words:
        raise HTTPException(
            status_code=400,
            detail="Dodaj przynajmniej jedno hasło do nowej kategorii.",
        )

    with db_session() as client:
        existing = client.execute(
            "SELECT 1 FROM words WHERE LOWER(category) = LOWER(?) LIMIT 1",
            [name],
        )
        if existing.rows:
            raise HTTPException(
                status_code=400, detail="Kategoria o tej nazwie już istnieje."
            )

        statements = [
            ("INSERT INTO words (category, word) VALUES (?, ?)", [name, w])
            for w in cleaned_words
        ]
        client.batch(statements)
        return {"name": name, "count": len(cleaned_words)}


@app.put("/api/categories/{category_name}")
def rename_category(
    category_name: str, payload: CategoryRename
) -> dict[str, Any]:
    old_name = category_name.strip()
    new_name = payload.new_name.strip()
    if not new_name or new_name == "Wszystkie":
        raise HTTPException(
            status_code=400, detail="Podaj poprawną nową nazwę kategorii."
        )

    with db_session() as client:
        exists = client.execute(
            "SELECT 1 FROM words WHERE category = ? LIMIT 1", [old_name]
        )
        if not exists.rows:
            raise HTTPException(
                status_code=404, detail="Nie znaleziono tej kategorii."
            )

        if old_name != new_name:
            conflict = client.execute(
                "SELECT 1 FROM words WHERE LOWER(category) = LOWER(?) AND category != ? LIMIT 1",
                [new_name, old_name],
            )
            if conflict.rows:
                raise HTTPException(
                    status_code=400,
                    detail="Kategoria o tej nazwie już istnieje.",
                )

            client.execute(
                "UPDATE words SET category = ? WHERE category = ?",
                [new_name, old_name],
            )
            client.execute(
                "UPDATE game_sessions SET selected_category = ? WHERE selected_category = ?",
                [new_name, old_name],
            )
            client.execute(
                "UPDATE rooms SET selected_category = ? WHERE selected_category = ?",
                [new_name, old_name],
            )

        return {"old_name": old_name, "new_name": new_name}


@app.delete("/api/categories/{category_name}")
def delete_category(category_name: str) -> dict[str, Any]:
    name = category_name.strip()
    with db_session() as client:
        exists = client.execute(
            "SELECT 1 FROM words WHERE category = ? LIMIT 1", [name]
        )
        if not exists.rows:
            raise HTTPException(
                status_code=404, detail="Nie znaleziono tej kategorii."
            )

        other_cats = client.execute(
            "SELECT COUNT(DISTINCT category) FROM words WHERE category != ?",
            [name],
        )
        if int(other_cats.rows[0][0]) == 0:
            raise HTTPException(
                status_code=400,
                detail="Nie można usunąć ostatniej kategorii w bazie.",
            )

        client.execute("DELETE FROM words WHERE category = ?", [name])
        client.execute(
            "UPDATE game_sessions SET selected_category = 'Wszystkie' WHERE selected_category = ?",
            [name],
        )
        client.execute(
            "UPDATE rooms SET selected_category = 'Wszystkie' WHERE selected_category = ?",
            [name],
        )
        return {"deleted": True, "name": name}


@app.get("/api/words")
def list_words(category: Optional[str] = Query(default=None)) -> dict[str, Any]:
    with db_session() as client:
        if category and category != "Wszystkie":
            res = client.execute(
                "SELECT id, category, word FROM words WHERE category = ? ORDER BY word",
                [category],
            )
        else:
            res = client.execute(
                "SELECT id, category, word FROM words ORDER BY category, word"
            )
        words = [
            {"id": int(row[0]), "category": str(row[1]), "word": str(row[2])}
            for row in res.rows
        ]
        return {"words": words}


@app.post("/api/words")
def add_word(payload: WordCreate) -> dict[str, Any]:
    category = payload.category.strip()
    word = payload.word.strip()
    if not category or not word:
        raise HTTPException(
            status_code=400, detail="Podaj kategorię oraz hasło."
        )

    with db_session() as client:
        dup = client.execute(
            "SELECT 1 FROM words WHERE category = ? AND LOWER(word) = LOWER(?) LIMIT 1",
            [category, word],
        )
        if dup.rows:
            raise HTTPException(
                status_code=400,
                detail="To hasło już istnieje w tej kategorii.",
            )

        client.execute(
            "INSERT INTO words (category, word) VALUES (?, ?)",
            [category, word],
        )
        res = client.execute(
            "SELECT id FROM words WHERE category = ? AND word = ? ORDER BY id DESC LIMIT 1",
            [category, word],
        )
        word_id = int(res.rows[0][0])
        return {"id": word_id, "category": category, "word": word}


@app.put("/api/words/{word_id}")
def update_word(word_id: int, payload: WordUpdate) -> dict[str, Any]:
    new_word = payload.word.strip()
    if not new_word:
        raise HTTPException(status_code=400, detail="Hasło nie może być puste.")

    with db_session() as client:
        existing = client.execute(
            "SELECT category FROM words WHERE id = ?", [word_id]
        )
        if not existing.rows:
            raise HTTPException(
                status_code=404, detail="Nie znaleziono tego hasła."
            )

        target_category = (
            payload.category.strip()
            if payload.category and payload.category.strip()
            else str(existing.rows[0][0])
        )
        dup = client.execute(
            "SELECT 1 FROM words WHERE category = ? AND LOWER(word) = LOWER(?) AND id != ? LIMIT 1",
            [target_category, new_word, word_id],
        )
        if dup.rows:
            raise HTTPException(
                status_code=400,
                detail="Takie hasło już istnieje w tej kategorii.",
            )

        client.execute(
            "UPDATE words SET category = ?, word = ? WHERE id = ?",
            [target_category, new_word, word_id],
        )
        return {"id": word_id, "category": target_category, "word": new_word}


@app.delete("/api/words/{word_id}")
def delete_word(word_id: int) -> dict[str, Any]:
    with db_session() as client:
        existing = client.execute(
            "SELECT category FROM words WHERE id = ?", [word_id]
        )
        if not existing.rows:
            raise HTTPException(
                status_code=404, detail="Nie znaleziono tego hasła."
            )

        total = client.execute("SELECT COUNT(*) FROM words")
        if int(total.rows[0][0]) <= 1:
            raise HTTPException(
                status_code=400,
                detail="Musi zostać przynajmniej jedno hasło w bazie.",
            )

        client.execute("DELETE FROM words WHERE id = ?", [word_id])
        return {"deleted": True, "id": word_id}


# ---------------------------------------------------------------------------
# Player Groups Endpoints
# ---------------------------------------------------------------------------


@app.get("/api/groups")
def list_groups() -> dict[str, Any]:
    with db_session() as client:
        res = client.execute(
            "SELECT id, name, player_names FROM player_groups ORDER BY id DESC"
        )
        groups = [
            {
                "id": int(row[0]),
                "name": str(row[1]),
                "player_names": json.loads(row[2]),
            }
            for row in res.rows
        ]
        return {"groups": groups}


@app.post("/api/groups")
def save_group(payload: PlayerGroupCreate) -> dict[str, Any]:
    name = payload.name.strip()
    players = _clean_names(payload.player_names)
    if not name or not players:
        raise HTTPException(
            status_code=400,
            detail="Podaj nazwę ekipy oraz co najmniej jednego gracza.",
        )

    with db_session() as client:
        players_json = json.dumps(players, ensure_ascii=False)
        existing = client.execute(
            "SELECT id FROM player_groups WHERE name = ?", [name]
        )
        if existing.rows:
            group_id = int(existing.rows[0][0])
            client.execute(
                "UPDATE player_groups SET player_names = ? WHERE id = ?",
                [players_json, group_id],
            )
        else:
            client.execute(
                "INSERT INTO player_groups (name, player_names) VALUES (?, ?)",
                [name, players_json],
            )
            res = client.execute(
                "SELECT id FROM player_groups WHERE name = ?", [name]
            )
            group_id = int(res.rows[0][0])

        return {"id": group_id, "name": name, "player_names": players}


@app.delete("/api/groups/{group_id}")
def delete_group(group_id: int) -> dict[str, Any]:
    with db_session() as client:
        client.execute("DELETE FROM player_groups WHERE id = ?", [group_id])
        return {"deleted": True, "id": group_id}


# ---------------------------------------------------------------------------
# Pass & Play Session Endpoints
# ---------------------------------------------------------------------------


@app.get("/api/session/{session_id}")
def get_session(session_id: str) -> dict[str, Any]:
    with db_session() as client:
        session = fetch_session(client, session_id)
        if session is None:
            session = create_default_session(client, session_id)
        return session


@app.post("/api/session/{session_id}/settings")
def update_session_settings(
    session_id: str, payload: SessionSettingsUpdate
) -> dict[str, Any]:
    players = _clean_names(payload.player_names)
    if not players:
        raise HTTPException(
            status_code=400, detail="Lista graczy nie może być pusta."
        )

    with db_session() as client:
        session = fetch_session(client, session_id)
        if session is None:
            create_default_session(client, session_id)

        max_impostors = max(1, len(players) - 1)
        impostor_count = max(1, min(payload.impostor_count, max_impostors))

        client.execute(
            """
            UPDATE game_sessions
            SET player_names = ?,
                impostor_count = ?,
                selected_category = ?,
                show_category_to_impostor = ?,
                prevent_consecutive_impostor = ?,
                chaos_mode = ?
            WHERE session_id = ?
            """,
            [
                json.dumps(players, ensure_ascii=False),
                impostor_count,
                payload.selected_category,
                int(payload.show_category_to_impostor),
                int(payload.prevent_consecutive_impostor),
                int(payload.chaos_mode),
                session_id,
            ],
        )
        updated = fetch_session(client, session_id)
        assert updated is not None
        return updated


@app.post("/api/session/{session_id}/start-round")
def start_session_round(session_id: str) -> dict[str, Any]:
    with db_session() as client:
        session = fetch_session(client, session_id)
        if session is None:
            raise HTTPException(
                status_code=404, detail="Nie znaleziono sesji gry."
            )

        players = session["player_names"]
        if len(players) < 3:
            raise HTTPException(
                status_code=400,
                detail="Potrzeba minimum 3 graczy, aby rozpocząć rundę.",
            )

        indices = list(range(len(players)))
        word, category, updated_used = pick_word(
            client, session["selected_category"], session["used_words"]
        )
        roles_by_idx, new_last_impostors = assign_roles(
            player_keys=indices,
            impostor_count=session["impostor_count"],
            prevent_consecutive=session["prevent_consecutive_impostor"],
            last_impostors=session["last_impostor_indices"],
            chaos_mode=session["chaos_mode"],
        )
        roles_json = {str(k): v for k, v in roles_by_idx.items()}
        starter_idx = random.choice(indices)

        client.execute(
            """
            UPDATE game_sessions
            SET phase = ?,
                current_player_index = ?,
                roles = ?,
                last_impostor_indices = ?,
                secret_word = ?,
                secret_category = ?,
                starter_player_index = ?,
                used_words = ?
            WHERE session_id = ?
            """,
            [
                "reveal",
                0,
                json.dumps(roles_json, ensure_ascii=False),
                json.dumps(new_last_impostors),
                word,
                category,
                starter_idx,
                json.dumps(updated_used, ensure_ascii=False),
                session_id,
            ],
        )
        updated = fetch_session(client, session_id)
        assert updated is not None
        return updated


@app.post("/api/session/{session_id}/advance")
def advance_session(session_id: str) -> dict[str, Any]:
    with db_session() as client:
        session = fetch_session(client, session_id)
        if session is None:
            raise HTTPException(
                status_code=404, detail="Nie znaleziono sesji gry."
            )

        if session["phase"] != "reveal":
            return session

        next_idx = session["current_player_index"] + 1
        if next_idx >= len(session["player_names"]):
            next_phase = "discussion"
        else:
            next_phase = "reveal"

        client.execute(
            """
            UPDATE game_sessions
            SET phase = ?, current_player_index = ?
            WHERE session_id = ?
            """,
            [next_phase, next_idx, session_id],
        )
        updated = fetch_session(client, session_id)
        assert updated is not None
        return updated


@app.post("/api/session/{session_id}/back-to-setup")
def session_back_to_setup(session_id: str) -> dict[str, Any]:
    with db_session() as client:
        session = fetch_session(client, session_id)
        if session is None:
            raise HTTPException(
                status_code=404, detail="Nie znaleziono sesji gry."
            )

        client.execute(
            """
            UPDATE game_sessions
            SET phase = ?,
                current_player_index = ?,
                roles = ?,
                secret_word = ?,
                secret_category = ?,
                starter_player_index = ?
            WHERE session_id = ?
            """,
            ["setup", 0, "{}", "", "", 0, session_id],
        )
        updated = fetch_session(client, session_id)
        assert updated is not None
        return updated


# ---------------------------------------------------------------------------
# Multi-Device Room Endpoints
# ---------------------------------------------------------------------------


@app.post("/api/rooms")
def create_room(payload: RoomCreateRequest) -> dict[str, Any]:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Podaj swój nick.")

    with db_session() as client:
        room_code = generate_room_code(client)
        players = [{"id": payload.player_id, "name": name}]
        client.execute(
            """
            INSERT INTO rooms (
                room_code, host_player_id, phase, players, impostor_count,
                selected_category, show_category_to_impostor,
                prevent_consecutive_impostor, chaos_mode, roles,
                last_impostor_ids, secret_word, secret_category,
                starter_player_id, ready_player_ids, round_number, used_words
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            [
                room_code,
                payload.player_id,
                "lobby",
                json.dumps(players, ensure_ascii=False),
                1,
                "Wszystkie",
                1,
                1,
                0,
                "{}",
                "[]",
                "",
                "",
                "",
                "[]",
                0,
                "[]",
            ],
        )
        room = fetch_room_raw(client, room_code)
        assert room is not None
        return serialize_room_for_player(room, payload.player_id)


@app.post("/api/rooms/join")
def join_room(payload: RoomJoinRequest) -> dict[str, Any]:
    name = payload.name.strip()
    code = payload.room_code.strip().upper()
    if not name:
        raise HTTPException(status_code=400, detail="Podaj swój nick.")

    with db_session() as client:
        room = fetch_room_raw(client, code)
        if room is None:
            raise HTTPException(
                status_code=404, detail="Nie znaleziono pokoju o takim kodzie."
            )

        players = room["players"]
        existing_idx = next(
            (i for i, p in enumerate(players) if p["id"] == payload.player_id),
            None,
        )

        if existing_idx is not None:
            players[existing_idx]["name"] = name
        else:
            if room["phase"] != "lobby":
                raise HTTPException(
                    status_code=400,
                    detail="Gra w tym pokoju już trwa. Poczekaj na powrót do lobby.",
                )
            players.append({"id": payload.player_id, "name": name})

        client.execute(
            "UPDATE rooms SET players = ? WHERE room_code = ?",
            [json.dumps(players, ensure_ascii=False), code],
        )
        updated = fetch_room_raw(client, code)
        assert updated is not None
        return serialize_room_for_player(updated, payload.player_id)


@app.get("/api/rooms/{room_code}")
def get_room(
    room_code: str, player_id: Optional[str] = Query(default=None)
) -> dict[str, Any]:
    with db_session() as client:
        room = fetch_room_raw(client, room_code)
        if room is None:
            raise HTTPException(
                status_code=404, detail="Pokój nie istnieje lub został zamknięty."
            )
        if player_id and not any(
            p["id"] == player_id for p in room["players"]
        ):
            raise HTTPException(
                status_code=404, detail="Nie jesteś już w tym pokoju."
            )
        return serialize_room_for_player(room, player_id)


@app.post("/api/rooms/{room_code}/settings")
def update_room_settings(
    room_code: str, payload: RoomSettingsUpdate
) -> dict[str, Any]:
    with db_session() as client:
        room = fetch_room_raw(client, room_code)
        if room is None:
            raise HTTPException(status_code=404, detail="Pokój nie istnieje.")
        if room["host_player_id"] != payload.player_id:
            raise HTTPException(
                status_code=403,
                detail="Tylko host może zmieniać ustawienia pokoju.",
            )

        max_impostors = max(1, len(room["players"]) - 1)
        impostor_count = max(1, min(payload.impostor_count, max_impostors))

        client.execute(
            """
            UPDATE rooms
            SET impostor_count = ?,
                selected_category = ?,
                show_category_to_impostor = ?,
                prevent_consecutive_impostor = ?,
                chaos_mode = ?
            WHERE room_code = ?
            """,
            [
                impostor_count,
                payload.selected_category,
                int(payload.show_category_to_impostor),
                int(payload.prevent_consecutive_impostor),
                int(payload.chaos_mode),
                room["room_code"],
            ],
        )
        updated = fetch_room_raw(client, room_code)
        assert updated is not None
        return serialize_room_for_player(updated, payload.player_id)


@app.post("/api/rooms/{room_code}/start")
def start_room(room_code: str, payload: RoomPlayerAction) -> dict[str, Any]:
    with db_session() as client:
        room = fetch_room_raw(client, room_code)
        if room is None:
            raise HTTPException(status_code=404, detail="Pokój nie istnieje.")
        if room["host_player_id"] != payload.player_id:
            raise HTTPException(
                status_code=403, detail="Tylko host może rozpocząć grę."
            )

        updated = start_room_round(client, room)
        return serialize_room_for_player(updated, payload.player_id)


@app.post("/api/rooms/{room_code}/ready")
def toggle_ready(room_code: str, payload: RoomPlayerAction) -> dict[str, Any]:
    with db_session() as client:
        room = fetch_room_raw(client, room_code)
        if room is None:
            raise HTTPException(status_code=404, detail="Pokój nie istnieje.")
        if room["phase"] != "playing":
            raise HTTPException(
                status_code=400, detail="Runda nie jest aktywna."
            )
        player_ids = [p["id"] for p in room["players"]]
        if payload.player_id not in player_ids:
            raise HTTPException(
                status_code=403, detail="Nie jesteś graczem w tym pokoju."
            )

        ready_ids = list(room["ready_player_ids"])
        if payload.player_id in ready_ids:
            ready_ids.remove(payload.player_id)
        else:
            ready_ids.append(payload.player_id)

        if all(pid in ready_ids for pid in player_ids):
            updated = start_room_round(client, room)
            return serialize_room_for_player(updated, payload.player_id)

        client.execute(
            "UPDATE rooms SET ready_player_ids = ? WHERE room_code = ?",
            [json.dumps(ready_ids), room["room_code"]],
        )
        updated = fetch_room_raw(client, room_code)
        assert updated is not None
        return serialize_room_for_player(updated, payload.player_id)


@app.post("/api/rooms/{room_code}/lobby")
def room_to_lobby(room_code: str, payload: RoomPlayerAction) -> dict[str, Any]:
    with db_session() as client:
        room = fetch_room_raw(client, room_code)
        if room is None:
            raise HTTPException(status_code=404, detail="Pokój nie istnieje.")
        if room["host_player_id"] != payload.player_id:
            raise HTTPException(
                status_code=403,
                detail="Tylko host może wrócić do lobby.",
            )

        client.execute(
            """
            UPDATE rooms
            SET phase = ?,
                roles = ?,
                secret_word = ?,
                secret_category = ?,
                starter_player_id = ?,
                ready_player_ids = ?
            WHERE room_code = ?
            """,
            ["lobby", "{}", "", "", "", "[]", room["room_code"]],
        )
        updated = fetch_room_raw(client, room_code)
        assert updated is not None
        return serialize_room_for_player(updated, payload.player_id)


@app.post("/api/rooms/{room_code}/leave")
def leave_room(room_code: str, payload: RoomPlayerAction) -> dict[str, Any]:
    with db_session() as client:
        room = fetch_room_raw(client, room_code)
        if room is None:
            return {"deleted": True, "room": None}

        remaining = [
            p for p in room["players"] if p["id"] != payload.player_id
        ]
        if not remaining:
            client.execute(
                "DELETE FROM rooms WHERE room_code = ?", [room["room_code"]]
            )
            return {"deleted": True, "room": None}

        new_host = (
            remaining[0]["id"]
            if room["host_player_id"] == payload.player_id
            else room["host_player_id"]
        )
        ready_ids = [
            pid for pid in room["ready_player_ids"] if pid != payload.player_id
        ]

        if room["phase"] == "playing" and len(remaining) < 3:
            client.execute(
                """
                UPDATE rooms
                SET host_player_id = ?,
                    players = ?,
                    phase = ?,
                    roles = ?,
                    secret_word = ?,
                    secret_category = ?,
                    starter_player_id = ?,
                    ready_player_ids = ?
                WHERE room_code = ?
                """,
                [
                    new_host,
                    json.dumps(remaining, ensure_ascii=False),
                    "lobby",
                    "{}",
                    "",
                    "",
                    "",
                    "[]",
                    room["room_code"],
                ],
            )
        else:
            client.execute(
                """
                UPDATE rooms
                SET host_player_id = ?, players = ?, ready_player_ids = ?
                WHERE room_code = ?
                """,
                [
                    new_host,
                    json.dumps(remaining, ensure_ascii=False),
                    json.dumps(ready_ids),
                    room["room_code"],
                ],
            )
            updated = fetch_room_raw(client, room_code)
            if (
                updated
                and updated["phase"] == "playing"
                and all(
                    p["id"] in updated["ready_player_ids"]
                    for p in updated["players"]
                )
            ):
                updated = start_room_round(client, updated)
                return {
                    "deleted": False,
                    "room": serialize_room_for_player(updated),
                }

        updated = fetch_room_raw(client, room_code)
        return {
            "deleted": False,
            "room": serialize_room_for_player(updated) if updated else None,
        }
