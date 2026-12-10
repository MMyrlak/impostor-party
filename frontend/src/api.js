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
