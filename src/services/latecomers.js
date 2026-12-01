import { getAll, insert, update } from "../data/db.js";
import { audit, auditOnce, notify, notifyOnce } from "../utils/index.js";
import { ADMIN_ROLES, requireRole } from "./authorization.js";

export function recordLate(data, actor) {
  const allowedRoles = data.source === "gatepass"
    ? [...ADMIN_ROLES, "HOD", "Faculty/Staff", "Security Personnel"]
    : [...ADMIN_ROLES, "HOD", "Faculty/Staff"];
  requireRole(actor, allowedRoles, "Only campus administrators, HODs or Faculty/Staff can record late arrivals.");
  const student = getAll("users").find((x) => x.id === data.studentId && x.role === "Student");
  if (!student) throw new Error("Choose a student from the directory.");
  if (["HOD", "Faculty/Staff"].includes(actor.role) && student.departmentId !== actor.departmentId) throw new Error("You can only manage late arrivals in your department.");
  const record = insert("lateRecords", { ...data, studentId: student.id, departmentId: student.departmentId, recordedBy: actor.id, source: data.source || "manual", idCollected: Boolean(data.idCollected), idReturned: false, returnedAt: null });
  audit(actor.id, "Recorded late arrival", `${student.name} · ${data.reason}`);
  const monthRecords = getAll("lateRecords").filter((x) => x.studentId === student.id && x.date.slice(0, 7) === data.date.slice(0, 7));
  const threshold = getAll("settings")[0]?.repeatLateThreshold || 3, marker = `repeat-late-${student.id}-${data.date.slice(0, 7)}`;
  if (monthRecords.length >= threshold) {
    getAll("users").filter((x) => x.role === "HOD" && x.departmentId === student.departmentId).forEach((x) =>
      notifyOnce(x.id, marker, `${student.name} has ${monthRecords.length} late arrivals this month.`, "/latecomers"));
    auditOnce(actor.id, marker, "Repeat late threshold reached", marker);
  }
  return record;
}
export function returnStudentId(id, actor) {
  requireRole(actor, [...ADMIN_ROLES, "HOD", "Faculty/Staff"], "Your role cannot update student ID-card records.");
  const record = getAll("lateRecords").find((x) => x.id === id);
  if (!record) throw new Error("Late arrival record not found.");
  const student = getAll("users").find((x) => x.id === record.studentId);
  if (["HOD", "Faculty/Staff"].includes(actor.role) && student?.departmentId !== actor.departmentId) throw new Error("You can only manage late arrivals in your department.");
  const item = update("lateRecords", id, { idReturned: true, returnedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) });
  audit(actor.id, "Returned student ID card", item.studentId); return item;
}
