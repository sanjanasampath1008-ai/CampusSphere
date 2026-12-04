import { consumeOneTimeToken, getAll, insert, update } from "../data/db.js";
import { audit, notify, signedToken, verifyToken } from "../utils/index.js";
import { recordLate } from "./latecomers.js";

export function requestPass(data, actor) {
  if (!["Student", "Faculty/Staff"].includes(actor.role)) throw new Error("Only students and Faculty/Staff can request a gate pass.");
  if (!data.reason.trim() || !data.outTime || !data.expectedReturn || data.expectedReturn <= data.outTime) throw new Error("Add a reason and a return time later than departure.");
  if (data.isOnDuty) {
    const event = getAll("events").find((item) => item.id === data.eventId && item.status === "approved" && item.date >= new Date().toISOString().slice(0, 10));
    const eligible = actor.role === "Student"
      ? getAll("registrations").some((registration) => registration.eventId === event?.id && registration.studentId === actor.id)
      : event?.coordinatorId === actor.id;
    if (!event || !eligible) throw new Error("On-Duty passes must be linked to an upcoming event you are registered for or assigned to.");
  }
  return insert("gatePasses", { ...data, studentId: actor.id, isOnDuty: Boolean(data.isOnDuty), eventId: data.eventId || null, status: "pending", approvedBy: null, token: null, actualExit: null, actualReturn: null, exitLat: null, exitLng: null, returnLat: null, returnLng: null });
}
export function decidePass(id, decision, remarks, actor) {
  const item = getAll("gatePasses").find((x) => x.id === id);
  if (!item) throw new Error("Gate pass not found.");
  const student = getAll("users").find((x) => x.id === item.studentId);
  if (!["HOD", "Super Admin"].includes(actor.role) ||
    !["approve", "reject"].includes(decision) || item.status !== "pending" ||
    actor.role === "HOD" && (item.studentId === actor.id || student?.departmentId !== actor.departmentId)) throw new Error("This pass request is not available for your approval.");
  update("gatePasses", id, { status: decision === "approve" ? "approved" : "rejected", approvedBy: actor.id, token: decision === "approve" ? `PASS-${crypto.randomUUID()}` : null, remarks });
  audit(actor.id, `${decision === "approve" ? "Approved" : "Rejected"} gate pass`, student?.name || item.studentId);
  if (student) notify(student.id, `Your gate pass was ${decision === "approve" ? "approved" : "rejected"}.${remarks ? ` ${remarks}` : ""}`, "/gate-passes");
}
export function rotatingPassToken(item) { return signedToken({ passId: item.id, studentId: item.studentId, staticToken: item.token }); }
export async function scanPass(value, location, actor) {
  if (!["Security Personnel", "Super Admin"].includes(actor.role)) return { valid: false, reason: "Only Security Personnel or the Super Admin can scan gate passes." };
  const result = verifyToken(value);
  const item = result.valid ? getAll("gatePasses").find((x) => x.id === result.payload.passId && x.studentId === result.payload.studentId && x.token === result.payload.staticToken) : null;
  if (!result.valid) return { valid: false, reason: result.reason || "Invalid, expired or unknown pass." };
  if (!item || !["approved", "out"].includes(item.status)) return { valid: false, reason: "Pass is invalid, expired or already completed." };
  try {
    const consumed = await consumeOneTimeToken(value, { passId: item.id, usedBy: actor.id, usedAt: new Date().toISOString() });
    if (!consumed) return { valid: false, reason: "This QR token has already been used. Ask the student to refresh their pass." };
  } catch (error) {
    return { valid: false, reason: `Could not securely record this scan: ${error.message}` };
  }
  const student = getAll("users").find((x) => x.id === item.studentId), now = new Date().toISOString();
  if (item.status === "approved") {
    update("gatePasses", item.id, { status: "out", actualExit: now, exitLat: location?.lat ?? null, exitLng: location?.lng ?? null });
    audit(actor.id, "Scanned gate pass exit", student?.name || item.studentId);
    return { valid: true, action: "exit", student, pass: item };
  }
  update("gatePasses", item.id, { status: "completed", actualReturn: now, returnLat: location?.lat ?? null, returnLng: location?.lng ?? null });
  audit(actor.id, "Scanned gate pass return", student?.name || item.studentId);
  if (student?.role === "Student" && now.slice(11, 16) > item.expectedReturn) {
    recordLate({ studentId: student.id, date: now.slice(0, 10), time: now.slice(11, 16), reason: `Late gate-pass return · ${item.reason}`, idCollected: false, source: "gatepass" }, actor);
    getAll("users").filter((x) => x.role === "HOD" && x.departmentId === student.departmentId).forEach((x) => notify(x.id, `${student.name} returned after their expected gate-pass time.`, "/latecomers"));
  }
  return { valid: true, action: "return", student, pass: item };
}
