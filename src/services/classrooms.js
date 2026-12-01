import { getAll, insert, remove, update } from "../data/db.js";
import { audit, venueClash } from "../utils/index.js";
import { ADMIN_ROLES, requireRole } from "./authorization.js";

export function saveVenue(data, actor) {
  requireRole(actor, [...ADMIN_ROLES, "HOD"], "Only campus administrators or HODs can manage classrooms.");
  if (!data.name.trim() || !data.roomNo.trim() || Number(data.capacity) < 1) throw new Error("Add a room name, number and positive capacity.");
  const saved = data.id ? update("venues", data.id, data) : insert("venues", { ...data, status: "available" });
  audit(actor.id, data.id ? "Updated venue" : "Created venue", saved.name); return saved;
}
export function deleteVenue(id, actor) {
  requireRole(actor, ADMIN_ROLES, "Only Super Admin or Campus Administrator can delete records.");
  if (getAll("bookings").some((x) => x.venueId === id && !["cancelled", "rejected"].includes(x.status)) || getAll("events").some((x) => x.venueId === id && !["rejected", "completed"].includes(x.status))) throw new Error("This venue has active bookings or events and cannot be deleted.");
  remove("venues", id); audit(actor.id, "Deleted venue", id);
}
export function findFreeVenues({ capacity, facilities, date, startTime, endTime }) {
  return getAll("venues").filter((x) => x.status === "available" && x.capacity >= Number(capacity || 0) && (facilities || []).every((f) => x.facilities.includes(f)) && !venueClash(x.id, date, startTime, endTime));
}
