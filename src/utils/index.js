import { getAll, getById, insert, insertIfAbsent, update } from "../data/db.js";

export function notify(userId, message, link = "/notifications") {
  return insert("notifications", { userId, message, link, read: false, createdAt: new Date().toISOString() });
}
export function notifyOnce(userId, key, message, link = "/notifications") {
  const id = `notification-${key}-${userId}`;
  return getById("notifications", id) || insertIfAbsent("notifications", { id, userId, message, link, read: false, createdAt: new Date().toISOString() });
}
export function audit(userId, action, details) {
  return insert("auditLogs", { userId, action, details, createdAt: new Date().toISOString() });
}
export function auditOnce(userId, key, action, details) {
  const id = `audit-${key}-${userId}`;
  return getById("auditLogs", id) || insertIfAbsent("auditLogs", { id, userId, action, details, createdAt: new Date().toISOString() });
}
export function venueClash(venueId, date, start, end, excludeId) {
  const overlaps = (a, b) => start < b && end > a;
  return getAll("bookings").some((x) => x.id !== excludeId && x.venueId === venueId && x.date === date && x.status === "approved" && overlaps(x.startTime, x.endTime)) ||
    getAll("events").some((x) => x.id !== excludeId && x.venueId === venueId && x.date === date && x.status === "approved" && overlaps(x.startTime, x.endTime));
}
export function haversine(lat1, lng1, lat2, lng2) {
  const rad = (x) => x * Math.PI / 180;
  const dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
const SECRET = "campussphere-demo-token-v1";
function encode(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function signature(body) {
  let hash = 2166136261;
  for (const char of `${SECRET}:${body}`) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0).toString(36);
}
export function signedToken(payload) {
  const body = encode(JSON.stringify({ ...payload, issuedAt: Date.now() }));
  return `${body}.${signature(body)}`;
}
export function verifyToken(token) {
  try {
    const [body, sig, ...extra] = token.split(".");
    if (!body || !sig || extra.length || signature(body) !== sig) return { valid: false, reason: "Invalid signature" };
    const binary = atob(body.replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder().decode(bytes));
    if (Date.now() - payload.issuedAt > 60000 || payload.issuedAt > Date.now() + 5000) return { valid: false, reason: "Token expired", payload };
    return { valid: true, payload };
  } catch { return { valid: false, reason: "Invalid token" }; }
}
export function getDepartmentName(id) { return getAll("departments").find((item) => item.id === id)?.name || "Unassigned"; }
export function setVenueMaintenance(venueId, unavailable) {
  if (!venueId) return;
  const open = getAll("complaints").some((x) => x.venueId === venueId && x.status !== "resolved");
  update("venues", venueId, { status: unavailable || open ? "maintenance" : "available" });
}
export function csvDownload(filename, rows) {
  const escape = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const blob = new Blob([rows.map((row) => row.map(escape).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = filename; a.click(); URL.revokeObjectURL(url);
}
