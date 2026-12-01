import { getAll, update } from "../data/db.js";
export function markRead(id) { return update("notifications", id, { read: true }); }
export function markAllRead(userId) { getAll("notifications").filter((x) => x.userId === userId && !x.read).forEach((x) => markRead(x.id)); }
