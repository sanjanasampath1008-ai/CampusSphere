import { getAll, insert, update } from "../data/db.js";
import { audit, notify, setVenueMaintenance } from "../utils/index.js";
import { ADMIN_ROLES, requireRole } from "./authorization.js";

export function raiseComplaint(data, actor) {
  requireRole(actor, [...ADMIN_ROLES, "Faculty/Staff", "Student"], "Your role cannot submit campus complaints.");
  if (!data.category || data.description.trim().length < 8) throw new Error("Choose a category and describe the issue in at least 8 characters.");
  const now = new Date().toISOString();
  const item = insert("complaints", { ...data, raisedBy: actor.id, priority: data.priority || "medium", status: "open", assignedTo: null, resolutionNote: "", createdAt: now, resolvedAt: null, timeline: [{ status: "open", note: "Complaint submitted", at: now, by: actor.id }] });
  setVenueMaintenance(data.venueId, true);
  audit(actor.id, "Raised complaint", `${data.category}: ${data.description}`);
  getAll("users").filter((x) => ["Campus Administrator", "Super Admin"].includes(x.role)).forEach((x) => notify(x.id, `${data.priority} priority complaint: ${data.category}`, "/complaints"));
  return item;
}
export function updateComplaint(id, changes, actor) {
  const item = getAll("complaints").find((x) => x.id === id);
  if (!item) throw new Error("Complaint not found.");
  const allowedFields = ["status", "resolutionNote", "note", "assignedTo", "priority", "departmentId", "completionPhoto"];
  if (Object.keys(changes).some((key) => !allowedFields.includes(key))) throw new Error("This complaint update contains unsupported fields.");
  if (actor.role === "Maintenance Staff") {
    if (item.assignedTo !== actor.id || changes.assignedTo !== undefined || changes.priority !== undefined || changes.departmentId !== undefined) throw new Error("You can only update tasks assigned to you.");
    if (changes.status && !["in_progress", "resolved"].includes(changes.status)) throw new Error("Maintenance staff can mark assigned tasks in progress or resolved.");
    if (changes.status === "resolved" && (!(changes.resolutionNote || changes.note || "").trim() || !changes.completionPhoto)) throw new Error("Add work details and upload completion evidence before resolving this complaint.");
  } else {
    if (changes.completionPhoto !== undefined) throw new Error("Only assigned Maintenance Staff can upload completion evidence.");
    requireRole(actor, ADMIN_ROLES, "Your role cannot manage complaint status.");
    if (changes.status && !["open", "assigned", "in_progress", "resolved"].includes(changes.status)) throw new Error("Choose a valid complaint status.");
    if (changes.priority && !["low", "medium", "high", "critical"].includes(changes.priority)) throw new Error("Choose a valid complaint priority.");
    if (changes.assignedTo && !getAll("users").some((user) => user.id === changes.assignedTo && user.role === "Maintenance Staff")) throw new Error("Assign the complaint to a Maintenance Staff account.");
  }
  const status = changes.status || item.status, now = new Date().toISOString();
  const note = changes.resolutionNote || changes.note ||
    (changes.assignedTo ? "Task assigned to maintenance." :
      changes.priority ? `Priority updated to ${changes.priority}.` :
        changes.departmentId ? `Department reassigned to ${changes.departmentId}.` : `Status updated to ${status}.`);
  const saved = update("complaints", id, { ...changes, status, resolvedAt: status === "resolved" ? now : item.resolvedAt, timeline: [...(item.timeline || []), { status, note, at: now, by: actor.id }] });
  setVenueMaintenance(item.venueId, status !== "resolved");
  audit(actor.id, status !== item.status ? `Changed complaint to ${status}` : "Updated complaint", `${item.category}: ${note}`);
  if (item.raisedBy) notify(item.raisedBy, `Your ${item.category.toLowerCase()} complaint is ${status.replace("_", " ")}.`, "/complaints");
  if (changes.assignedTo && changes.assignedTo !== item.assignedTo) notify(changes.assignedTo, `A ${item.priority} priority ${item.category.toLowerCase()} task was assigned to you.`, "/complaints");
  return saved;
}
