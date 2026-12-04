import { getAll, insert, update } from "../data/db.js";
import { audit, notify } from "../utils/index.js";
import { requireRole } from "./authorization.js";

const userById = (id) => getAll("users").find((user) => user.id === id);
const ADMIN = ["Super Admin", "Campus Administrator"];

export function visibleAnnouncements(actor) {
  return getAll("announcements").filter((item) =>
    item.scope === "campus" ||
    item.scope === "department" && item.departmentId === actor.departmentId ||
    item.scope === "event" && (
      item.createdBy === actor.id ||
      getAll("registrations").some((registration) =>
        registration.eventId === item.eventId && registration.studentId === actor.id
      )
    )
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function publishAnnouncement(data, actor) {
  if (!data.title?.trim() || !data.body?.trim()) throw new Error("Add an announcement title and message.");
  const scope = data.scope || "campus";
  if (scope === "campus" && !ADMIN.includes(actor.role)) throw new Error("Only campus administrators can publish campus announcements.");
  if (scope === "department" && !["HOD", "Faculty/Staff"].includes(actor.role)) throw new Error("Only department HODs and Faculty/Staff can publish department announcements.");
  if (scope === "department" && data.departmentId !== actor.departmentId) throw new Error("You can only publish to your own department.");
  if (scope === "event") {
    const event = getAll("events").find((item) => item.id === data.eventId);
    if (actor.role !== "Event Coordinator" || event?.coordinatorId !== actor.id || event.status !== "approved") {
      throw new Error("Event announcements are limited to your own approved events.");
    }
  }
  if (!["campus", "department", "event"].includes(scope)) throw new Error("Choose a valid announcement audience.");
  const announcement = insert("announcements", {
    title: data.title.trim(),
    body: data.body.trim(),
    scope,
    departmentId: scope === "department" ? actor.departmentId : null,
    eventId: scope === "event" ? data.eventId : null,
    createdBy: actor.id,
    createdAt: new Date().toISOString()
  });
  const recipients = getAll("users").filter((user) =>
    user.id !== actor.id &&
    (scope === "campus" ||
      scope === "department" && user.departmentId === actor.departmentId ||
      scope === "event" && getAll("registrations").some((registration) =>
        registration.eventId === data.eventId && registration.studentId === user.id
      ))
  );
  recipients.forEach((user) => notify(user.id, `Announcement: ${announcement.title}`, "/communications"));
  audit(actor.id, "Published announcement", announcement.title);
  return announcement;
}

export function allowedMessageRecipients(actor) {
  const roleMap = {
    "Super Admin": ["Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"],
    "Campus Administrator": ["Super Admin", "HOD", "Faculty/Staff", "Security Personnel", "Maintenance Staff", "Event Coordinator"],
    HOD: ["Campus Administrator", "Super Admin", "Faculty/Staff"],
    "Faculty/Staff": ["HOD", "Campus Administrator"],
    Student: ["HOD", "Campus Administrator"],
    "Security Personnel": ["Campus Administrator"],
    "Maintenance Staff": ["Campus Administrator"],
    "Event Coordinator": ["HOD", "Campus Administrator"]
  };
  return getAll("users").filter((user) =>
    user.id !== actor.id &&
    roleMap[actor.role]?.includes(user.role) &&
    (user.role !== "HOD" || ADMIN.includes(actor.role) || user.departmentId === actor.departmentId)
  );
}

export function visibleMessages(actor) {
  return getAll("messages").filter((item) => item.fromUserId === actor.id || item.toUserId === actor.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function sendMessage(toUserId, body, actor) {
  const recipient = allowedMessageRecipients(actor).find((user) => user.id === toUserId);
  if (!recipient) throw new Error("Choose an authorized recipient.");
  if (!body?.trim() || body.trim().length > 2000) throw new Error("Write a message up to 2,000 characters.");
  const message = insert("messages", {
    fromUserId: actor.id,
    toUserId,
    body: body.trim(),
    createdAt: new Date().toISOString()
  });
  notify(toUserId, `New message from ${actor.name}.`, "/communications");
  return message;
}

export function visibleLeaveRequests(actor) {
  return getAll("leaveRequests").filter((item) =>
    item.requesterId === actor.id ||
    actor.role === "HOD" && item.departmentId === actor.departmentId ||
    actor.role === "Super Admin"
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function requestLeave(data, actor) {
  requireRole(actor, ["Faculty/Staff"], "Only Faculty/Staff can submit leave requests.");
  if (!data.startDate || !data.endDate || data.startDate < new Date().toISOString().slice(0, 10) ||
    data.endDate < data.startDate || !data.reason?.trim()) {
    throw new Error("Enter valid leave dates and a reason.");
  }
  const item = insert("leaveRequests", {
    requesterId: actor.id,
    departmentId: actor.departmentId,
    leaveType: String(data.leaveType || "Personal").trim(),
    startDate: data.startDate,
    endDate: data.endDate,
    reason: data.reason.trim(),
    status: "pending",
    reviewedBy: null,
    remarks: "",
    createdAt: new Date().toISOString()
  });
  getAll("users").filter((user) => user.role === "HOD" && user.departmentId === actor.departmentId)
    .forEach((user) => notify(user.id, `${actor.name} submitted a leave request.`, "/communications"));
  return item;
}

export function decideLeaveRequest(id, decision, remarks, actor) {
  requireRole(actor, ["HOD", "Super Admin"], "Your role cannot review leave requests.");
  const item = visibleLeaveRequests(actor).find((request) => request.id === id && request.status === "pending");
  if (!item || actor.role === "HOD" && item.departmentId !== actor.departmentId) throw new Error("This leave request is outside your approval scope.");
  if (!["approved", "rejected"].includes(decision)) throw new Error("Choose approve or reject.");
  const saved = update("leaveRequests", id, {
    status: decision,
    reviewedBy: actor.id,
    remarks: String(remarks || "").trim()
  });
  notify(item.requesterId, `Your leave request was ${decision}.${remarks ? ` ${remarks}` : ""}`, "/communications");
  audit(actor.id, `${decision === "approved" ? "Approved" : "Rejected"} leave request`, item.id);
  return saved;
}

export function visibleEscalations(actor) {
  return getAll("escalations").filter((item) =>
    item.fromUserId === actor.id ||
    item.toRole === actor.role &&
      (actor.role !== "HOD" || item.departmentId === actor.departmentId)
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function hasOpenEscalation(recordType, recordId, toRole) {
  return getAll("escalations").some((item) =>
    item.recordType === recordType && item.recordId === recordId &&
    item.toRole === toRole && item.status === "open"
  );
}

export function escalateRequest(data, actor) {
  if (!["HOD", "Campus Administrator"].includes(actor.role)) throw new Error("Only an HOD or Campus Administrator can escalate an issue.");
  if (!data.note?.trim()) throw new Error("Add a short reason for escalating this issue.");
  const toRole = actor.role === "HOD" ? "Campus Administrator" : "Super Admin";
  if (data.recordId) {
    const record = data.recordType === "Hall booking"
      ? getAll("bookings").find((item) => item.id === data.recordId && item.status.startsWith("pending"))
      : data.recordType === "Event proposal"
        ? getAll("events").find((item) => item.id === data.recordId && item.status.startsWith("pending"))
        : data.recordType === "Gate pass"
          ? getAll("gatePasses").find((item) => item.id === data.recordId && item.status === "pending")
          : null;
    if (!record) throw new Error("Choose a pending request to escalate.");
    const departmentId = record.departmentId ||
      userById(record.requestedBy || record.studentId)?.departmentId;
    if (actor.role === "HOD" && departmentId !== actor.departmentId) {
      throw new Error("You can only escalate requests from your department.");
    }
  }
  const item = insert("escalations", {
    fromUserId: actor.id,
    toRole,
    departmentId: actor.role === "HOD" ? actor.departmentId : null,
    recordType: data.recordType || "general",
    recordId: data.recordId || null,
    note: data.note.trim(),
    status: "open",
    createdAt: new Date().toISOString()
  });
  getAll("users").filter((user) => user.role === toRole &&
    (toRole !== "HOD" || user.departmentId === actor.departmentId)
  ).forEach((user) => notify(user.id, `Escalation from ${actor.name}: ${item.note}`, "/communications"));
  return item;
}

export function resolveEscalation(id, actor) {
  const item = visibleEscalations(actor).find((record) => record.id === id && record.status === "open");
  if (!item || item.toRole !== actor.role) throw new Error("This escalation is not assigned to you.");
  return update("escalations", id, { status: "resolved", resolvedBy: actor.id, resolvedAt: new Date().toISOString() });
}

export function visibleSecurityReports(actor) {
  return getAll("securityReports").filter((item) =>
    item.reportedBy === actor.id || ADMIN.includes(actor.role)
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function resolveSecurityReport(id, actor) {
  requireRole(actor, ADMIN, "Only campus administrators can review incident reports.");
  const item = visibleSecurityReports(actor).find((report) => report.id === id && report.status === "open");
  if (!item) throw new Error("This report is already closed or unavailable.");
  return update("securityReports", id, { status: "reviewed", reviewedBy: actor.id, reviewedAt: new Date().toISOString() });
}

export function reportSecurityIncident(data, actor) {
  requireRole(actor, ["Security Personnel"], "Only Security Personnel can file security incident reports.");
  if (!data.description?.trim() || data.description.trim().length < 8) throw new Error("Describe the security concern in at least 8 characters.");
  const report = insert("securityReports", {
    reportedBy: actor.id,
    description: data.description.trim(),
    location: String(data.location || "").trim(),
    urgency: data.urgency || "medium",
    status: "open",
    createdAt: new Date().toISOString()
  });
  getAll("users").filter((user) => user.role === "Campus Administrator" || user.role === "Super Admin")
    .forEach((user) => notify(user.id, `Security report (${report.urgency}): ${report.description}`, "/communications"));
  return report;
}

export function assignResponsibility(data, actor) {
  requireRole(actor, ADMIN, "Only campus administrators can assign operational responsibilities.");
  const assignee = userById(data.assignedTo);
  if (!assignee || !["HOD", "Faculty/Staff", "Security Personnel", "Maintenance Staff", "Event Coordinator"].includes(assignee.role)) {
    throw new Error("Choose a valid operational assignee.");
  }
  if (!data.title?.trim() || !data.dueDate) throw new Error("Add a task title and due date.");
  const item = insert("responsibilities", {
    title: data.title.trim(),
    details: String(data.details || "").trim(),
    assignedTo: assignee.id,
    assignedBy: actor.id,
    dueDate: data.dueDate,
    status: "assigned",
    createdAt: new Date().toISOString()
  });
  notify(assignee.id, `New operational responsibility: ${item.title}`, "/communications");
  return item;
}

export function visibleResponsibilities(actor) {
  return getAll("responsibilities").filter((item) =>
    item.assignedTo === actor.id || item.assignedBy === actor.id || ADMIN.includes(actor.role)
  ).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function updateResponsibility(id, status, actor) {
  const item = visibleResponsibilities(actor).find((record) => record.id === id);
  if (!item) throw new Error("Responsibility not found.");
  if (!["in_progress", "completed"].includes(status)) throw new Error("Choose a valid responsibility status.");
  if (actor.id !== item.assignedTo && !ADMIN.includes(actor.role)) throw new Error("You can only update work assigned to you.");
  return update("responsibilities", id, { status, updatedAt: new Date().toISOString() });
}

export function reportUnavailableMaterial(description, actor) {
  requireRole(actor, ["Maintenance Staff"], "Only Maintenance Staff can report unavailable materials.");
  if (!description?.trim()) throw new Error("Describe the unavailable material or resource.");
  const report = insert("securityReports", {
    reportedBy: actor.id,
    description: `Unavailable material: ${description.trim()}`,
    location: "",
    urgency: "medium",
    status: "open",
    category: "maintenance",
    createdAt: new Date().toISOString()
  });
  getAll("users").filter((user) => ADMIN.includes(user.role))
    .forEach((user) => notify(user.id, `Maintenance reported an unavailable resource: ${description.trim()}`, "/communications"));
  return report;
}
