const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.detail || "Wystąpił błąd połączenia z serwerem.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export const api = {
  getCategories: () => request("/api/categories"),
  createCategory: (name, words) =>
    request("/api/categories", {
      method: "POST",
      body: JSON.stringify({ name, words }),
    }),
  renameCategory: (oldName, newName) =>
    request(`/api/categories/${encodeURIComponent(oldName)}`, {
      method: "PUT",
      body: JSON.stringify({ new_name: newName }),
    }),
  deleteCategory: (name) =>
    request(`/api/categories/${encodeURIComponent(name)}`, {
      method: "DELETE",
    }),

  getWords: (category) =>
    request(
      category
        ? `/api/words?category=${encodeURIComponent(category)}`
        : "/api/words"
    ),
  addWord: (category, word) =>
    request("/api/words", {
      method: "POST",
      body: JSON.stringify({ category, word }),
    }),
  updateWord: (wordId, word, category) =>
    request(`/api/words/${wordId}`, {
      method: "PUT",
      body: JSON.stringify({ word, category }),
    }),
  deleteWord: (wordId) =>
    request(`/api/words/${wordId}`, { method: "DELETE" }),

  getGroups: () => request("/api/groups"),
  saveGroup: (name, player_names) =>
    request("/api/groups", {
      method: "POST",
      body: JSON.stringify({ name, player_names }),
    }),
  deleteGroup: (groupId) =>
    request(`/api/groups/${groupId}`, { method: "DELETE" }),

  getSession: (sessionId) => request(`/api/session/${encodeURIComponent(sessionId)}`),
  updateSessionSettings: (sessionId, settings) =>
    request(`/api/session/${encodeURIComponent(sessionId)}/settings`, {
      method: "POST",
      body: JSON.stringify(settings),
    }),
  startSessionRound: (sessionId) =>
    request(`/api/session/${encodeURIComponent(sessionId)}/start-round`, {
      method: "POST",
    }),
  advanceSession: (sessionId) =>
    request(`/api/session/${encodeURIComponent(sessionId)}/advance`, {
      method: "POST",
    }),
  backSessionToSetup: (sessionId) =>
    request(`/api/session/${encodeURIComponent(sessionId)}/back-to-setup`, {
      method: "POST",
    }),

  createRoom: (player_id, name) =>
    request("/api/rooms", {
      method: "POST",
      body: JSON.stringify({ player_id, name }),
    }),
  joinRoom: (room_code, player_id, name) =>
    request("/api/rooms/join", {
      method: "POST",
      body: JSON.stringify({ room_code, player_id, name }),
    }),
  getRoom: (roomCode, playerId) =>
    request(
      `/api/rooms/${encodeURIComponent(roomCode)}?player_id=${encodeURIComponent(playerId)}`
    ),
  updateRoomSettings: (roomCode, settings) =>
    request(`/api/rooms/${encodeURIComponent(roomCode)}/settings`, {
      method: "POST",
      body: JSON.stringify(settings),
    }),
  startRoom: (roomCode, player_id) =>
    request(`/api/rooms/${encodeURIComponent(roomCode)}/start`, {
      method: "POST",
      body: JSON.stringify({ player_id }),
    }),
  toggleRoomReady: (roomCode, player_id) =>
    request(`/api/rooms/${encodeURIComponent(roomCode)}/ready`, {
      method: "POST",
      body: JSON.stringify({ player_id }),
    }),
  roomToLobby: (roomCode, player_id) =>
    request(`/api/rooms/${encodeURIComponent(roomCode)}/lobby`, {
      method: "POST",
      body: JSON.stringify({ player_id }),
    }),
  leaveRoom: (roomCode, player_id) =>
    request(`/api/rooms/${encodeURIComponent(roomCode)}/leave`, {
      method: "POST",
      body: JSON.stringify({ player_id }),
    }),
};
