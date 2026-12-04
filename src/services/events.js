import { getAll, insert, update } from "../data/db.js";
import { audit, notify, venueClash } from "../utils/index.js";
import { ADMIN_ROLES, requireRole } from "./authorization.js";
import { hasOpenEscalation, resolveEscalation } from "./communications.js";

export function createEvent(data, actor) {
  requireRole(actor, [...ADMIN_ROLES, "Event Coordinator", "Faculty/Staff"], "Your role cannot create an event.");
  if (!data.title.trim() || !data.description.trim() || Number(data.maxParticipants) < 1) throw new Error("Complete the event title, description and participant capacity.");
  if (getAll("venues").find((x) => x.id === data.venueId)?.status === "maintenance") throw new Error("This venue is under maintenance.");
  if (venueClash(data.venueId, data.date, data.startTime, data.endTime)) throw new Error("This venue already has an approved booking or event.");
  const adminCreated = ADMIN_ROLES.includes(actor.role);
  const item = insert("events", { ...data, coordinatorId: actor.id, departmentId: actor.departmentId, maxParticipants: Number(data.maxParticipants), teamSize: Number(data.teamSize || 1), status: adminCreated ? "approved" : "pending_hod" });
  if (!adminCreated) getAll("users").filter((x) => x.role === "HOD" && x.departmentId === actor.departmentId).forEach((x) => notify(x.id, `New event for approval: ${item.title}`, "/events"));
  else getAll("users").filter((x) => x.role === "Student").forEach((x) => notify(x.id, `Registration is open for ${item.title}.`, "/events"));
  audit(actor.id, "Created event", item.title); return item;
}
export function decideEvent(id, decision, remarks, actor) {
  const item = getAll("events").find((x) => x.id === id);
  if (!item) throw new Error("Event not found.");
  if (!["approve", "reject"].includes(decision)) throw new Error("Choose approve or reject.");
  const authorized = actor.role === "Super Admin" && item.status.startsWith("pending") ||
    (actor.role === "HOD" && item.status === "pending_hod" && item.departmentId === actor.departmentId) ||
    (actor.role === "Campus Administrator" && (item.status === "pending_admin" ||
      hasOpenEscalation("Event proposal", item.id, "Campus Administrator")));
  if (!authorized || item.coordinatorId === actor.id && actor.role !== "Super Admin") throw new Error("This event is not awaiting your approval.");
  if (decision === "approve" && getAll("venues").find((x) => x.id === item.venueId)?.status === "maintenance") throw new Error("This venue is under maintenance and cannot be approved.");
  if (decision === "approve" && venueClash(item.venueId, item.date, item.startTime, item.endTime, id)) throw new Error("The venue now has a conflicting booking or event.");
  const status = decision === "reject" ? "rejected" : item.status === "pending_hod" ? "pending_admin" : "approved";
  update("events", id, { status, remarks });
  if (actor.role === "Campus Administrator" && hasOpenEscalation("Event proposal", id, "Campus Administrator")) {
    const escalation = getAll("escalations").find((record) => record.recordId === id && record.recordType === "Event proposal" && record.status === "open");
    if (escalation) resolveEscalation(escalation.id, actor);
  }
  audit(actor.id, `${decision === "reject" ? "Rejected" : "Approved"} event`, `${item.title}${remarks ? ` · ${remarks}` : ""}`);
  const coordinator = getAll("users").find((x) => x.id === item.coordinatorId);
  if (coordinator) notify(coordinator.id, `Your event "${item.title}" is ${status.replace("_", " ")}.`, "/events");
  if (status === "pending_admin") getAll("users").filter((x) => x.role === "Campus Administrator").forEach((x) => notify(x.id, `HOD approved "${item.title}". Final approval needed.`, "/events"));
  if (status === "approved") getAll("users").filter((x) => x.role === "Student").forEach((x) => notify(x.id, `Registration is open for ${item.title}.`, "/events"));
}
export function registerForEvent(eventId, data, actor) {
  if (actor.role !== "Student") throw new Error("Only students can register for events.");
  const item = getAll("events").find((x) => x.id === eventId && x.status === "approved");
  if (!item) throw new Error("This event is not open for registration.");
  if (getAll("registrations").some((x) => x.eventId === eventId && x.studentId === actor.id)) throw new Error("You are already registered for this event.");
  if (getAll("registrations").filter((x) => x.eventId === eventId).length >= item.maxParticipants) throw new Error("This event is full.");
  const members = data.teamMembers || [];
  if (new Set(members).size !== members.length || members.includes(actor.id) || members.some((id) => !getAll("users").some((person) => person.id === id && person.role === "Student"))) throw new Error("Choose unique student teammates from the campus directory.");
  if (item.allowTeams && data.teamName && members.length + 1 !== item.teamSize) throw new Error(`This event needs exactly ${item.teamSize} members per team, including you.`);
  const registration = insert("registrations", { eventId, studentId: actor.id, teamName: data.teamName || "", teamMembers: data.teamMembers || [], token: `REG-${crypto.randomUUID()}`, attended: false, attendedAt: null, rating: null, feedback: "" });
  notify(actor.id, `Your place at ${item.title} is confirmed.`, "/events");
  notify(item.coordinatorId, `${actor.name} registered for ${item.title}.`, "/events"); return registration;
}
export function markAttendance(token, actor) {
  const item = getAll("registrations").find((x) => x.token === token);
  if (!item) throw new Error("Registration token not found.");
  if (item.attended) throw new Error("This registration has already been checked in.");
  const event = getAll("events").find((x) => x.id === item.eventId);
  if (!event || !["Super Admin", "Event Coordinator", "Faculty/Staff"].includes(actor.role) ||
    actor.role !== "Super Admin" && event.coordinatorId !== actor.id) throw new Error("You are not the coordinator for this event.");
  update("registrations", item.id, { attended: true, attendedAt: new Date().toISOString() });
  audit(actor.id, "Marked event attendance", item.id);
  notify(item.studentId, "Your event attendance is confirmed. Your certificate is ready after the event.", "/events");
  return item;
}
export function completeEvent(item, actor) {
  requireRole(actor, ["Super Admin", "Event Coordinator", "Faculty/Staff"], "Your role cannot complete this event.");
  if (actor.role !== "Super Admin" && item.coordinatorId !== actor.id) throw new Error("You can only complete events you coordinate.");
  if (item.status !== "approved" || item.date > new Date().toISOString().slice(0, 10)) throw new Error("Only approved events on or before today can be completed.");
  const saved = update("events", item.id, { status: "completed" });
  audit(actor.id, "Completed event", item.title);
  getAll("registrations").filter((x) => x.eventId === item.id && x.attended).forEach((x) => notify(x.studentId, `${item.title} is complete. Share your feedback and download your certificate.`, "/events"));
  return saved;
}

export function saveFeedback(id, rating, feedback, actor) {
  const registration = getAll("registrations").find((item) => item.id === id);
  const event = registration && getAll("events").find((item) => item.id === registration.eventId);
  if (!registration || registration.studentId !== actor.id || !registration.attended || event?.status !== "completed") throw new Error("Feedback is available only to students who attended a completed event.");
  const value = Number(rating);
  if (!Number.isInteger(value) || value < 1 || value > 5) throw new Error("Choose a rating from 1 to 5.");
  return update("registrations", id, { rating: value, feedback: String(feedback || "").slice(0, 1000) });
}
