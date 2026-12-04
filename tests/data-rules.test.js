import test from "node:test";
import assert from "node:assert/strict";

const storage = new Map();
globalThis.localStorage = {
  getItem(key) { return storage.get(key) || null; },
  setItem(key, value) { storage.set(key, String(value)); },
  removeItem(key) { storage.delete(key); }
};

const { getAll, insert, remove, update } = await import("../src/data/db.js");
const { recordLate } = await import("../src/services/latecomers.js");
const { decidePass, rotatingPassToken, scanPass } = await import("../src/services/gatepasses.js");
const { saveUser } = await import("../src/services/users.js");
const { updateComplaint } = await import("../src/services/complaints.js");
const { requestBooking, decideBooking } = await import("../src/services/bookings.js");
const { createEvent, decideEvent } = await import("../src/services/events.js");
const communications = await import("../src/services/communications.js");

test("expanded seed data includes the requested additional student population", () => {
  assert.equal(getAll("users").length, 35);
  assert.equal(getAll("users").filter((user) => user.role === "Student").length, 25);
  assert.equal(getAll("lateRecords").length, 36);
  assert.equal(getAll("bookings").length, 12);
  assert.equal(getAll("events").length, 8);
  assert.equal(getAll("complaints").length, 16);
});

test("each department HOD can review that department's gate pass, booking and event", () => {
  const hods = getAll("users").filter((user) => user.role === "HOD");
  const eventVenue = getAll("venues").find((venue) => venue.status === "available");
  assert.equal(hods.length, 4);
  assert.ok(eventVenue);
  hods.forEach((hod, index) => {
    const student = getAll("users").find((user) => user.role === "Student" && user.departmentId === hod.departmentId);
    const pass = insert("gatePasses", {
      studentId: student.id, status: "pending", reason: "Department test",
      outTime: "09:00", expectedReturn: "10:00", isOnDuty: false
    });
    decidePass(pass.id, "approve", "", hod);
    assert.equal(getAll("gatePasses").find((item) => item.id === pass.id).status, "approved");

    const faculty = insert("users", {
      id: `test-faculty-${index}`, name: `Faculty ${index}`, email: `test-faculty-${index}@campus.edu`,
      role: "Faculty/Staff", departmentId: hod.departmentId, status: "approved"
    });
    const date = new Date(Date.now() + 40 * 86400000).toISOString().slice(0, 10);
    const booking = requestBooking({
      venueId: "hall-1", date, startTime: `${8 + index * 2}:00`, endTime: `${9 + index * 2}:00`,
      attendees: 20, purpose: `Department ${index} test`
    }, faculty);
    assert.equal(decideBooking(booking.id, "approve", "", hod), "pending_admin");
    const event = createEvent({
      title: `Department ${index} event`,
      description: "Testing department event approvals.",
      date, startTime: `${8 + index * 2}:00`, endTime: `${9 + index * 2}:00`,
      venueId: eventVenue.id, maxParticipants: 20, teamSize: 1
    }, faculty);
    decideEvent(event.id, "approve", "", hod);
    assert.equal(getAll("events").find((item) => item.id === event.id).status, "pending_admin");
  });
});

test("a security gate-pass return creates a late-arrival record", async () => {
  const security = getAll("users").find((user) => user.role === "Security Personnel");
  const pass = getAll("gatePasses").find((item) => item.status === "out");
  update("gatePasses", pass.id, { expectedReturn: "00:00" });
  const token = rotatingPassToken(getAll("gatePasses").find((item) => item.id === pass.id));
  const result = await scanPass(token, { lat: 12.9716, lng: 77.5946 }, security);

  assert.equal(result.valid, true);
  assert.equal(result.action, "return");
  assert.ok(getAll("lateRecords").some((record) =>
    record.studentId === pass.studentId && record.source === "gatepass"
  ));
});

test("security cannot create manual late-arrival records", () => {
  const security = getAll("users").find((user) => user.role === "Security Personnel");
  const student = getAll("users").find((user) => user.role === "Student");
  assert.throws(() => recordLate({
    studentId: student.id, date: new Date().toISOString().slice(0, 10),
    time: "09:00", reason: "Manual record", source: "manual"
  }, security), /can record late arrivals/);
});

test("faculty and Campus Administrators cannot approve gate passes", () => {
  const pass = getAll("gatePasses").find((item) => item.status === "pending");
  const faculty = getAll("users").find((user) => user.role === "Faculty/Staff");
  const campusAdmin = getAll("users").find((user) => user.role === "Campus Administrator");
  assert.throws(() => decidePass(pass.id, "approve", "", faculty), /not available for your approval/);
  assert.throws(() => decidePass(pass.id, "approve", "", campusAdmin), /not available for your approval/);
});

test("HODs cannot approve their own gate passes or edit complaints", () => {
  const hod = getAll("users").find((user) => user.role === "HOD");
  const pass = insert("gatePasses", {
    studentId: hod.id,
    status: "pending",
    reason: "Personal request",
    outTime: "09:00",
    expectedReturn: "10:00"
  });
  const complaint = getAll("complaints")[0];

  assert.throws(() => decidePass(pass.id, "approve", "", hod), /not available for your approval/);
  assert.throws(() => updateComplaint(complaint.id, { status: "resolved" }, hod), /cannot manage complaint status/);
  remove("gatePasses", pass.id);
});

test("Maintenance staff must provide work details and photo evidence to resolve a task", () => {
  const maintenance = getAll("users").find((user) => user.role === "Maintenance Staff");
  const task = getAll("complaints").find((complaint) => complaint.assignedTo === maintenance.id && complaint.status !== "resolved");
  assert.throws(() => updateComplaint(task.id, { status: "resolved", resolutionNote: "Replaced the broken part." }, maintenance), /completion evidence/);
  const saved = updateComplaint(task.id, {
    status: "resolved",
    resolutionNote: "Replaced the broken part.",
    completionPhoto: "data:image/png;base64,ZmFrZQ=="
  }, maintenance);
  assert.equal(saved.status, "resolved");
  assert.equal(saved.completionPhoto, "data:image/png;base64,ZmFrZQ==");
});

test("communications enforce role-scoped announcements, leave reviews and direct messages", () => {
  const faculty = getAll("users").find((user) => user.role === "Faculty/Staff");
  const departmentHod = getAll("users").find((user) => user.role === "HOD" && user.departmentId === faculty.departmentId);
  const sameDepartmentStudent = getAll("users").find((user) => user.role === "Student" && user.departmentId === faculty.departmentId);
  const otherDepartmentStudent = getAll("users").find((user) => user.role === "Student" && user.departmentId !== faculty.departmentId);
  const announcement = communications.publishAnnouncement({
    title: "Department update",
    body: "A department meeting is scheduled.",
    scope: "department",
    departmentId: faculty.departmentId
  }, faculty);

  assert.ok(communications.visibleAnnouncements(sameDepartmentStudent).some((item) => item.id === announcement.id));
  assert.ok(!communications.visibleAnnouncements(otherDepartmentStudent).some((item) => item.id === announcement.id));
  assert.ok(communications.allowedMessageRecipients(sameDepartmentStudent).some((person) => person.id === departmentHod.id));
  assert.throws(() => communications.sendMessage(otherDepartmentStudent.id, "Unauthorized recipient", sameDepartmentStudent), /authorized recipient/);

  const message = communications.sendMessage(departmentHod.id, "Could we discuss the timetable?", faculty);
  assert.ok(communications.visibleMessages(departmentHod).some((item) => item.id === message.id));
  const startDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const leave = communications.requestLeave({
    leaveType: "Personal", startDate, endDate: startDate, reason: "Personal appointment"
  }, faculty);
  communications.decideLeaveRequest(leave.id, "approved", "Approved.", departmentHod);
  assert.equal(communications.visibleLeaveRequests(faculty).find((item) => item.id === leave.id).status, "approved");
});

test("communications support escalations, incident reports and operational assignments", () => {
  const hod = getAll("users").find((user) => user.role === "HOD");
  const campusAdmin = getAll("users").find((user) => user.role === "Campus Administrator");
  const security = getAll("users").find((user) => user.role === "Security Personnel");
  const maintenance = getAll("users").find((user) => user.role === "Maintenance Staff");
  const escalation = communications.escalateRequest({ note: "Urgent department issue." }, hod);
  assert.ok(communications.visibleEscalations(campusAdmin).some((item) => item.id === escalation.id));
  communications.resolveEscalation(escalation.id, campusAdmin);

  const report = communications.reportSecurityIncident({
    description: "An unknown visitor is attempting to enter a restricted area.",
    location: "North gate",
    urgency: "high"
  }, security);
  assert.ok(communications.visibleSecurityReports(campusAdmin).some((item) => item.id === report.id));

  const responsibility = communications.assignResponsibility({
    title: "Inspect north gate lighting",
    assignedTo: maintenance.id,
    dueDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    details: "Check all lights after sunset."
  }, campusAdmin);
  communications.updateResponsibility(responsibility.id, "in_progress", maintenance);
  assert.equal(communications.visibleResponsibilities(maintenance).find((item) => item.id === responsibility.id).status, "in_progress");
});

test("Campus Administrators cannot manage user accounts", () => {
  const campusAdmin = getAll("users").find((user) => user.role === "Campus Administrator");
  assert.throws(() => saveUser({
    name: "Test User",
    email: "test-user@campus.edu",
    role: "Student",
    departmentId: "dept-cse",
    registerNo: "TEST001",
    password: "Pass@123456"
  }, campusAdmin), /Super Admin/);
});
