import os
from contextlib import contextmanager
from typing import Any, Generator

import libsql_client
from dotenv import load_dotenv

from seed_words import INITIAL_WORDS

load_dotenv()

RAW_TURSO_URL = os.getenv("TURSO_DATABASE_URL", "file:local_impostor.db").strip()
TURSO_DATABASE_URL = (
    RAW_TURSO_URL.replace("libsql://", "https://", 1)
    if RAW_TURSO_URL.startswith("libsql://")
    else RAW_TURSO_URL
)
TURSO_AUTH_TOKEN = os.getenv("TURSO_AUTH_TOKEN", "").strip() or None


def get_client() -> libsql_client.ClientSync:
    """Create a synchronous libsql client for Turso or local SQLite file."""
    kwargs: dict[str, Any] = {"url": TURSO_DATABASE_URL}
    if TURSO_AUTH_TOKEN and not TURSO_DATABASE_URL.startswith("file:"):
        kwargs["auth_token"] = TURSO_AUTH_TOKEN
    return libsql_client.create_client_sync(**kwargs)


@contextmanager
def db_session() -> Generator[libsql_client.ClientSync, None, None]:
    """Context manager that opens and closes a libsql client."""
    client = get_client()
    try:
        yield client
    finally:
        client.close()


def init_db() -> None:
    """Create database tables if missing and seed initial words when empty."""
    with db_session() as client:
        client.batch(
            [
                """
                CREATE TABLE IF NOT EXISTS words (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    category TEXT NOT NULL,
                    word TEXT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS player_groups (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL UNIQUE,
                    player_names TEXT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS game_sessions (
                    session_id TEXT PRIMARY KEY,
                    phase TEXT NOT NULL,
                    player_names TEXT NOT NULL,
                    impostor_count INTEGER NOT NULL,
                    selected_category TEXT NOT NULL,
                    show_category_to_impostor INTEGER NOT NULL,
                    prevent_consecutive_impostor INTEGER NOT NULL,
                    chaos_mode INTEGER NOT NULL,
                    current_player_index INTEGER NOT NULL,
                    roles TEXT NOT NULL,
                    last_impostor_indices TEXT NOT NULL,
                    secret_word TEXT NOT NULL,
                    secret_category TEXT NOT NULL,
                    starter_player_index INTEGER NOT NULL,
                    used_words TEXT NOT NULL
                )
                """,
                """
                CREATE TABLE IF NOT EXISTS rooms (
                    room_code TEXT PRIMARY KEY,
                    host_player_id TEXT NOT NULL,
                    phase TEXT NOT NULL,
                    players TEXT NOT NULL,
                    impostor_count INTEGER NOT NULL,
                    selected_category TEXT NOT NULL,
                    show_category_to_impostor INTEGER NOT NULL,
                    prevent_consecutive_impostor INTEGER NOT NULL,
                    chaos_mode INTEGER NOT NULL,
                    roles TEXT NOT NULL,
                    last_impostor_ids TEXT NOT NULL,
                    secret_word TEXT NOT NULL,
                    secret_category TEXT NOT NULL,
                    starter_player_id TEXT NOT NULL,
                    ready_player_ids TEXT NOT NULL,
                    round_number INTEGER NOT NULL,
                    used_words TEXT NOT NULL
                )
                """,
            ]
        )

        count_res = client.execute("SELECT COUNT(*) FROM words")
        total_words = int(count_res.rows[0][0]) if count_res.rows else 0
        if total_words == 0:
            statements = [
                (
                    "INSERT INTO words (category, word) VALUES (?, ?)",
                    [category, word],
                )
                for category, words in INITIAL_WORDS.items()
                for word in words
            ]
            client.batch(statements)
