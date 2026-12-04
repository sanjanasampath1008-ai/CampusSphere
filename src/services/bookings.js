import { getAll, insert, update } from "../data/db.js";
import { audit, notify, venueClash } from "../utils/index.js";
import { hasOpenEscalation, resolveEscalation } from "./communications.js";
export function requestBooking(data, actor) {
  if (!["Faculty/Staff", "HOD", "Event Coordinator"].includes(actor.role)) throw new Error("Your role cannot request a hall.");
  const venue = getAll("venues").find((x) => x.id === data.venueId && x.type === "hall");
  if (!venue) throw new Error("Choose a valid hall.");
  if (venue.status === "maintenance") throw new Error("This hall is under maintenance and cannot be booked.");
  if (Number(data.attendees) > venue.capacity) throw new Error(`This hall holds up to ${venue.capacity} people.`);
  if (!data.date || !data.startTime || !data.endTime || data.endTime <= data.startTime) throw new Error("Choose a valid date and time range.");
  if (venueClash(data.venueId, data.date, data.startTime, data.endTime)) throw new Error("That hall is reserved during this time.");
  const status = actor.role === "HOD" ? "pending_admin" : "pending_hod";
  const booking = insert("bookings", { ...data, attendees: Number(data.attendees), requestedBy: actor.id, status, remarks: "" });
  if (status === "pending_admin") {
    getAll("users").filter((x) => ["Campus Administrator", "Super Admin"].includes(x.role)).forEach((x) => notify(x.id, `New hall request: ${data.purpose}`, "/bookings"));
  } else {
    getAll("users").filter((x) => x.role === "HOD" && x.departmentId === actor.departmentId).forEach((x) => notify(x.id, `New hall request: ${data.purpose}`, "/bookings"));
  }
  return booking;
}
export function decideBooking(id, decision, remarks, actor) {
  const item = getAll("bookings").find((x) => x.id === id);
  if (!item) throw new Error("Booking not found.");
  if (!["approve", "reject"].includes(decision)) throw new Error("Choose approve or reject.");
  const requester = getAll("users").find((x) => x.id === item.requestedBy);
  const authorized = actor.role === "Super Admin" ||
    (actor.role === "HOD" && item.status === "pending_hod" && requester?.id !== actor.id && requester?.departmentId === actor.departmentId) ||
    (actor.role === "Campus Administrator" && (item.status === "pending_admin" ||
      hasOpenEscalation("Hall booking", item.id, "Campus Administrator")));
  if (!authorized) throw new Error("This booking is not awaiting your approval.");
  if (decision === "approve" && getAll("venues").find((x) => x.id === item.venueId)?.status === "maintenance") throw new Error("This hall is under maintenance and cannot be approved.");
  if (decision === "approve" && venueClash(item.venueId, item.date, item.startTime, item.endTime, item.id)) throw new Error("This hall now has a conflicting booking or event.");
  const status = decision === "reject" ? "rejected" : item.status === "pending_hod" ? "pending_admin" : "approved";
  update("bookings", id, { status, remarks });
  if (actor.role === "Campus Administrator" && hasOpenEscalation("Hall booking", id, "Campus Administrator")) {
    const escalation = getAll("escalations").find((record) => record.recordId === id && record.recordType === "Hall booking" && record.status === "open");
    if (escalation) resolveEscalation(escalation.id, actor);
  }
  audit(actor.id, decision === "reject" ? "Rejected booking" : "Approved booking", `${item.purpose}: ${remarks || status}`);
  if (requester) notify(requester.id, `Your booking "${item.purpose}" is ${status.replace("_", " ")}.`, "/bookings");
  if (status === "pending_admin") getAll("users").filter((x) => x.role === "Campus Administrator").forEach((x) => notify(x.id, `HOD approved "${item.purpose}". Final approval needed.`, "/bookings"));
  return status;
}
export function cancelBooking(id, actor) {
  const item = getAll("bookings").find((x) => x.id === id);
  const date = new Date().toISOString().slice(0, 10), time = new Date().toTimeString().slice(0, 5);
  if (!item || item.requestedBy !== actor.id || item.date < date || item.date === date && item.startTime <= time) throw new Error("Only your bookings before their start time can be cancelled.");
  update("bookings", id, { status: "cancelled" }); audit(actor.id, "Cancelled booking", item.purpose);
}
