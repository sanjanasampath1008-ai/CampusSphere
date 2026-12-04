import { supabase } from "./supabase.js";

const DB_KEY = "campussphere-db-v1";
const SESSION_KEY = "campussphere-session";
const THEME_KEY = "campussphere-theme";
const SEED_VERSION = 3;
const today = new Date();
const day = (offset = 0) => new Date(today.getTime() + offset * 86400000).toISOString().slice(0, 10);
const departments = ["CSE", "ECE", "MECH", "CIVIL"].map((name) => ({ id: `dep-${name.toLowerCase()}`, name }));
const roleUsers = [
  ["u-admin", "Aarav Mehta", "superadmin@campus.edu", "Super Admin", "cse"],
  ["u-campus", "Mira Shah", "admin@campus.edu", "Campus Administrator", "cse"],
  ["u-hod-cse", "Dr. Kavya Rao", "hod.cse@campus.edu", "HOD", "cse"],
  ["u-hod-ece", "Dr. Arjun Nair", "hod.ece@campus.edu", "HOD", "ece"],
  ["u-hod-mech", "Dr. Meera Iyer", "hod.mech@campus.edu", "HOD", "mech"],
  ["u-hod-civil", "Dr. Rohan Menon", "hod.civil@campus.edu", "HOD", "civil"],
  ["u-faculty", "Ishaan Patel", "faculty@campus.edu", "Faculty/Staff", "ece"],
  ["u-student", "Aarohi Sen", "student@campus.edu", "Student", "cse"],
  ["u-security", "Rohan Das", "security@campus.edu", "Security Personnel", "civil"],
  ["u-maint", "Neha Kapoor", "maintenance@campus.edu", "Maintenance Staff", "civil"],
  ["u-coordinator", "Dev Malhotra", "coordinator@campus.edu", "Event Coordinator", "cse"]
].map(([id, name, email, role, dep]) => ({
  id, name, email, password: "Pass@123", role, departmentId: `dep-${dep}`,
  status: "approved",
  registerNo: id === "u-student" ? "CS2024000" : `${dep.toUpperCase()}-${id.slice(2).toUpperCase()}`, phone: "+91 98765 43210"
}));
const names = ["Ananya Iyer", "Vihaan Sharma", "Diya Nair", "Arjun Gupta", "Sara Khan", "Kabir Reddy", "Isha Joshi", "Reyansh Das", "Myra Rao", "Ayaan Mehta", "Tara Sen", "Neil Patel", "Riya Kulkarni", "Aditya Menon", "Nisha Verma", "Dev Shah", "Kavita Das", "Om Prakash", "Meera Nair", "Siddharth Rao", "Aditi Reddy", "Karan Joshi", "Pooja Iyer", "Ibrahim Khan"];
const students = names.map((name, i) => ({
  id: `stu-${String(i + 1).padStart(3, "0")}`, name, email: `student${String(i + 1).padStart(2, "0")}@campus.edu`,
  password: "Pass@123", role: "Student", departmentId: departments[i % departments.length].id,
  status: "approved",
  registerNo: `${departments[i % departments.length].name}2024${String(i + 1).padStart(3, "0")}`,
  phone: `+91 98765 43${String(i).padStart(2, "0")}`
}));
const facilities = ["Smart board", "Projector", "Wi-Fi", "AC", "PC lab", "Mic system"];
const venues = [
  ...Array.from({ length: 8 }, (_, i) => ({ id: `room-${101 + i}`, name: `Learning Studio ${i + 1}`, type: "classroom", roomNo: `${101 + i}`, floor: Math.floor(i / 3) + 1, capacity: 36 + i % 4 * 12, facilities: facilities.slice(0, 3 + i % 4), status: "available" })),
  ...["Innovation Lab", "Networks Lab", "Design Studio"].map((name, i) => ({ id: `lab-${i + 1}`, name, type: "lab", roomNo: `L0${i + 1}`, floor: i + 1, capacity: 28 + i * 6, facilities: [facilities[2], facilities[3], facilities[4]], status: "available" })),
  { id: "hall-1", name: "Aurora Auditorium", type: "hall", roomNo: "A101", floor: 1, capacity: 420, facilities: [facilities[1], facilities[2], facilities[3], facilities[5]], status: "available" },
  { id: "hall-2", name: "The Commons Hall", type: "hall", roomNo: "B201", floor: 2, capacity: 180, facilities: [facilities[0], facilities[2], facilities[3]], status: "available" }
];
const users = [...roleUsers, ...students];
const lateRecords = Array.from({ length: 36 }, (_, i) => {
  const student = i < 3 ? roleUsers.find((user) => user.role === "Student") : students[(i - 3) % students.length];
  return { id: `late-${i + 1}`, studentId: student.id, date: day(-(i % 9 + 1)), time: `${8 + i % 2}:${String(i * 7 % 60).padStart(2, "0")}`, departmentId: student.departmentId, reason: ["Traffic delay", "Public transport", "Medical appointment", "Family emergency"][i % 4], idCollected: i % 3 !== 0, idReturned: i % 3 === 0, returnedAt: i % 3 === 0 ? "09:12" : null, recordedBy: "u-faculty", source: "manual" };
});
const bookings = [
  { id: "book-1", venueId: "hall-1", requestedBy: "u-faculty", purpose: "Annual department symposium", date: day(), startTime: "14:00", endTime: "16:00", attendees: 280, status: "approved", remarks: "" },
  { id: "book-2", venueId: "hall-2", requestedBy: "u-coordinator", purpose: "Alumni meet-up", date: day(1), startTime: "10:00", endTime: "12:30", attendees: 140, status: "pending_admin", remarks: "HOD approved" },
  { id: "book-3", venueId: "hall-2", requestedBy: "u-faculty", purpose: "Faculty workshop", date: day(2), startTime: "09:00", endTime: "12:00", attendees: 90, status: "pending_hod", remarks: "" },
  { id: "book-4", venueId: "hall-2", requestedBy: "u-hod-cse", purpose: "Project showcase", date: day(-2), startTime: "13:00", endTime: "15:00", attendees: 110, status: "approved", remarks: "" },
  { id: "book-5", venueId: "hall-1", requestedBy: "u-faculty", purpose: "Study skills seminar", date: day(4), startTime: "11:00", endTime: "13:00", attendees: 44, status: "rejected", remarks: "Reserved for examinations" },
  { id: "book-6", venueId: "hall-1", requestedBy: "u-coordinator", purpose: "Cultural evening", date: day(6), startTime: "17:00", endTime: "20:00", attendees: 360, status: "pending_hod", remarks: "" },
  { id: "book-7", venueId: "hall-2", requestedBy: "u-hod-cse", purpose: "Department advisory meeting", date: day(), startTime: "09:00", endTime: "10:30", attendees: 60, status: "approved", remarks: "" },
  { id: "book-8", venueId: "hall-1", requestedBy: "u-faculty", purpose: "Research poster session", date: day(1), startTime: "09:00", endTime: "11:00", attendees: 120, status: "approved", remarks: "" },
  { id: "book-9", venueId: "hall-1", requestedBy: "u-coordinator", purpose: "Student leadership forum", date: day(2), startTime: "13:00", endTime: "15:00", attendees: 180, status: "pending_admin", remarks: "HOD approved" },
  { id: "book-10", venueId: "hall-2", requestedBy: "u-faculty", purpose: "First-year project clinic", date: day(3), startTime: "09:00", endTime: "10:30", attendees: 95, status: "approved", remarks: "" },
  { id: "book-11", venueId: "hall-1", requestedBy: "u-hod-cse", purpose: "Academic planning session", date: day(7), startTime: "10:00", endTime: "12:00", attendees: 85, status: "approved", remarks: "" },
  { id: "book-12", venueId: "hall-1", requestedBy: "u-coordinator", purpose: "Community showcase", date: day(10), startTime: "10:00", endTime: "12:00", attendees: 150, status: "cancelled", remarks: "" }
];
const events = [
  { id: "event-1", title: "Future Forum 2026", description: "A day of bold ideas, emerging technology and student-led innovation.", date: day(5), startTime: "10:00", endTime: "16:00", venueId: "hall-1", coordinatorId: "u-coordinator", departmentId: "dep-cse", maxParticipants: 300, allowTeams: true, teamSize: 4, status: "approved" },
  { id: "event-2", title: "Design for Tomorrow", description: "A hands-on design sprint for a more sustainable campus.", date: day(9), startTime: "09:30", endTime: "13:30", venueId: "hall-2", coordinatorId: "u-faculty", departmentId: "dep-civil", maxParticipants: 140, allowTeams: true, teamSize: 3, status: "pending_hod" },
  { id: "event-3", title: "Signals & Systems Lab", description: "Discover the networks shaping our connected world.", date: day(13), startTime: "11:00", endTime: "14:00", venueId: "lab-2", coordinatorId: "u-coordinator", departmentId: "dep-ece", maxParticipants: 55, allowTeams: false, teamSize: 1, status: "pending_admin" },
  { id: "event-4", title: "Campus Connect Week", description: "A celebration of community, creativity and student life.", date: day(-20), startTime: "09:00", endTime: "18:00", venueId: "hall-1", coordinatorId: "u-coordinator", departmentId: "dep-cse", maxParticipants: 220, allowTeams: false, teamSize: 1, status: "completed" },
  { id: "event-5", title: "Build for Good Hackathon", description: "Student teams prototype practical tools for campus and community life.", date: day(3), startTime: "09:00", endTime: "16:00", venueId: "lab-3", coordinatorId: "u-coordinator", departmentId: "dep-cse", maxParticipants: 96, allowTeams: true, teamSize: 4, status: "approved" },
  { id: "event-6", title: "Green Campus Showcase", description: "Explore student-led ideas for a more sustainable campus.", date: day(7), startTime: "14:00", endTime: "17:00", venueId: "hall-2", coordinatorId: "u-faculty", departmentId: "dep-civil", maxParticipants: 160, allowTeams: false, teamSize: 1, status: "approved" },
  { id: "event-7", title: "Engineering Research Day", description: "A cross-department afternoon of demonstrations and short talks.", date: day(11), startTime: "10:00", endTime: "15:00", venueId: "hall-2", coordinatorId: "u-coordinator", departmentId: "dep-ece", maxParticipants: 170, allowTeams: true, teamSize: 3, status: "pending_hod" },
  { id: "event-8", title: "Career Connections", description: "Meet alumni and learn about pathways into emerging fields.", date: day(15), startTime: "09:00", endTime: "12:00", venueId: "hall-1", coordinatorId: "u-coordinator", departmentId: "dep-mech", maxParticipants: 250, allowTeams: false, teamSize: 1, status: "rejected" }
];
const registrationStudents = [roleUsers.find((user) => user.role === "Student"), ...students.slice(0, 20)];
const registrations = registrationStudents.map((s, i) => ({ id: `reg-${i + 1}`, eventId: i < 7 ? "event-4" : "event-1", studentId: s.id, teamName: i >= 1 && i < 4 ? "Orbit Makers" : "", teamMembers: i >= 1 && i < 4 ? students.slice(0, 3).map((u) => u.id) : [], token: `REG-2026-${1001 + i}`, attended: i < 5, attendedAt: i < 5 ? `${day(-20)}T10:0${i}:00` : null, rating: i < 5 ? 4 + i % 2 : null, feedback: i < 5 ? "A memorable day with thoughtful sessions." : "" }));
const gatePasses = [
  { id: "pass-1", studentId: "u-student", reason: "Medical appointment", outTime: "11:00", expectedReturn: "13:00", isOnDuty: false, eventId: null, status: "approved", approvedBy: "u-hod-cse", token: "PASS-ALPHA-9182", actualExit: null, actualReturn: null, exitLat: null, exitLng: null, returnLat: null, returnLng: null },
  { id: "pass-2", studentId: students[1].id, reason: "On-duty · Campus Connect Week", outTime: "10:00", expectedReturn: "18:00", isOnDuty: true, eventId: "event-4", status: "completed", approvedBy: "u-hod-cse", token: "PASS-BETA-2571", actualExit: `${day(-20)}T10:03:00`, actualReturn: `${day(-20)}T17:42:00`, exitLat: 12.9711, exitLng: 77.5943, returnLat: 12.9712, returnLng: 77.5945 },
  { id: "pass-3", studentId: students[4].id, reason: "Family commitment", outTime: "15:00", expectedReturn: "17:00", isOnDuty: false, eventId: null, status: "pending", approvedBy: null, token: null, actualExit: null, actualReturn: null, exitLat: null, exitLng: null, returnLat: null, returnLng: null },
  { id: "pass-4", studentId: students[7].id, reason: "On-duty · Campus Connect Week", outTime: "09:30", expectedReturn: "23:30", isOnDuty: true, eventId: "event-4", status: "out", approvedBy: "u-hod-cse", token: "PASS-GAMMA-6621", actualExit: new Date(Date.now() - 38 * 60000).toISOString(), actualReturn: null, exitLat: 12.9710, exitLng: 77.5941, returnLat: null, returnLng: null },
  { id: "pass-5", studentId: students[10].id, reason: "Personal errand", outTime: "12:00", expectedReturn: "13:30", isOnDuty: false, eventId: null, status: "rejected", approvedBy: "u-hod-cse", token: null, actualExit: null, actualReturn: null, exitLat: null, exitLng: null, returnLat: null, returnLng: null, remarks: "Please submit at least one hour in advance." },
  { id: "pass-6", studentId: students[2].id, reason: "Medical appointment", outTime: "10:30", expectedReturn: "12:00", isOnDuty: false, eventId: null, status: "pending", approvedBy: null, token: null, actualExit: null, actualReturn: null, exitLat: null, exitLng: null, returnLat: null, returnLng: null },
  { id: "pass-7", studentId: students[6].id, reason: "On-duty · Build for Good Hackathon", outTime: "08:30", expectedReturn: "17:30", isOnDuty: true, eventId: "event-5", status: "approved", approvedBy: "u-hod-cse", token: "PASS-DELTA-4483", actualExit: null, actualReturn: null, exitLat: null, exitLng: null, returnLat: null, returnLng: null },
  { id: "pass-8", studentId: students[9].id, reason: "Family appointment", outTime: "13:00", expectedReturn: "16:00", isOnDuty: false, eventId: null, status: "completed", approvedBy: "u-faculty", token: "PASS-EPSILON-7134", actualExit: `${day(-3)}T13:05:00`, actualReturn: `${day(-3)}T15:40:00`, exitLat: 12.9713, exitLng: 77.5949, returnLat: 12.9714, returnLng: 77.5947 },
  { id: "pass-9", studentId: students[13].id, reason: "Personal errand", outTime: "14:00", expectedReturn: "16:00", isOnDuty: false, eventId: null, status: "pending", approvedBy: null, token: null, actualExit: null, actualReturn: null, exitLat: null, exitLng: null, returnLat: null, returnLng: null },
  { id: "pass-10", studentId: students[17].id, reason: "On-duty · Green Campus Showcase", outTime: "13:00", expectedReturn: "18:00", isOnDuty: true, eventId: "event-6", status: "approved", approvedBy: "u-faculty", token: "PASS-ZETA-8291", actualExit: null, actualReturn: null, exitLat: null, exitLng: null, returnLat: null, returnLng: null },
  { id: "pass-11", studentId: students[21].id, reason: "Public transport delay", outTime: "16:00", expectedReturn: "18:00", isOnDuty: false, eventId: null, status: "rejected", approvedBy: "u-faculty", token: null, actualExit: null, actualReturn: null, exitLat: null, exitLng: null, returnLat: null, returnLng: null, remarks: "Please request before the departure time." }
];
const complaints = [
  ["Electrical", "room-103", "Ceiling lights are flickering in the east row.", "high", "open", null, -2],
  ["IT/Network", "lab-1", "Network drops during afternoon lab sessions.", "critical", "in_progress", "u-maint", -3],
  ["Furniture", "room-106", "Two chairs in the last row need repair.", "medium", "assigned", "u-maint", -1],
  ["Cleaning", null, "Please arrange an additional cleaning near the east entrance.", "low", "resolved", "u-maint", -5],
  ["Plumbing", "room-104", "Water is leaking near the sink.", "high", "open", null, -1],
  ["IT/Network", "lab-3", "Projector input is not detecting laptops.", "medium", "in_progress", "u-maint", -2],
  ["Other", "room-105", "A window latch needs adjustment.", "low", "resolved", "u-maint", -10],
  ["Electrical", null, "Pathway light outside block B is out.", "critical", "open", null, -2],
  ["Furniture", "room-101", "The lectern shelf is loose and needs tightening.", "low", "open", null, 0],
  ["Cleaning", "room-108", "Whiteboard marks remain after the previous class.", "low", "assigned", "u-maint", -1],
  ["Plumbing", "room-107", "Washbasin tap is dripping continuously.", "medium", "in_progress", "u-maint", -2],
  ["IT/Network", "room-102", "Wi-Fi signal is weak at the back of the room.", "high", "open", null, -2],
  ["Electrical", "lab-2", "One workbench outlet has stopped working.", "critical", "assigned", "u-maint", -3],
  ["Furniture", "room-104", "A desk needs a replacement drawer handle.", "medium", "resolved", "u-maint", -8],
  ["Other", "hall-2", "The side entrance door closer needs adjustment.", "high", "open", null, -1],
  ["Cleaning", null, "Please restock hand soap in the west block washrooms.", "medium", "resolved", "u-maint", -6]
].map(([category, venueId, description, priority, status, assignedTo, offset], i) => {
  const createdAt = new Date(Date.now() + offset * 86400000).toISOString();
  return { id: `complaint-${i + 1}`, raisedBy: i % 2 ? "u-student" : "u-faculty", venueId, category, departmentId: departments[i % 4].id, description, photoDataUrl: null, priority, status, assignedTo, resolutionNote: status === "resolved" ? "Issue resolved and verified." : "", createdAt, resolvedAt: status === "resolved" ? new Date(Date.now() + (offset + 1) * 86400000).toISOString() : null, timeline: [{ status: "open", note: "Complaint submitted", at: createdAt, by: i % 2 ? "u-student" : "u-faculty" }, ...(status !== "open" ? [{ status, note: status === "resolved" ? "Issue resolved and verified." : "Assigned to maintenance team", at: new Date(Date.now() + (offset + 0.5) * 86400000).toISOString(), by: assignedTo || "u-campus" }] : [])] };
});
const notifications = [
  { id: "notif-0", userId: "u-admin", message: "CampusSphere demo workspace is ready to configure.", link: "/settings", read: false, createdAt: new Date().toISOString() },
  { id: "notif-1", userId: "u-student", message: "Your gate pass is approved and ready at the gate.", link: "/gate-passes", read: false, createdAt: new Date().toISOString() },
  { id: "notif-2", userId: "u-campus", message: "A critical network complaint needs attention.", link: "/complaints", read: false, createdAt: new Date(Date.now() - 3600000).toISOString() },
  { id: "notif-3", userId: "u-coordinator", message: "Future Forum registration is open.", link: "/events", read: false, createdAt: new Date(Date.now() - 7200000).toISOString() },
  { id: "notif-4", userId: "u-hod-cse", message: "A new hall booking is awaiting your review.", link: "/bookings", read: false, createdAt: new Date(Date.now() - 86400000).toISOString() },
  { id: "notif-5", userId: "u-faculty", message: "Three student ID cards are still waiting to be returned.", link: "/latecomers", read: false, createdAt: new Date(Date.now() - 3000000).toISOString() },
  { id: "notif-6", userId: "u-security", message: "One student is currently outside campus on an approved pass.", link: "/security", read: false, createdAt: new Date(Date.now() - 1800000).toISOString() },
  { id: "notif-7", userId: "u-maint", message: "Two facilities tasks are assigned to your queue.", link: "/complaints", read: false, createdAt: new Date(Date.now() - 5400000).toISOString() },
  { id: "notif-8", userId: "u-hod-cse", message: "A new campus event is waiting for department review.", link: "/events", read: false, createdAt: new Date(Date.now() - 900000).toISOString() },
  { id: "notif-9", userId: "u-campus", message: "A hall booking has completed its HOD review.", link: "/bookings", read: false, createdAt: new Date(Date.now() - 1200000).toISOString() },
  { id: "notif-10", userId: students[0].id, message: "Build for Good Hackathon registration is open.", link: "/events", read: false, createdAt: new Date(Date.now() - 2400000).toISOString() },
  { id: "notif-11", userId: students[3].id, message: "Your gate pass is awaiting department approval.", link: "/gate-passes", read: false, createdAt: new Date(Date.now() - 3600000).toISOString() }
];
const seedData = {
  users, departments,
  venues: venues.map((venue) => ({ ...venue, status: complaints.some((item) => item.venueId === venue.id && item.status !== "resolved") ? "maintenance" : "available" })),
  lateRecords, bookings, gatePasses, events, registrations, complaints, notifications,
  auditLogs: [
    { id: "audit-1", userId: "u-campus", action: "Approved booking", details: "Annual department symposium · Aurora Auditorium", createdAt: new Date(Date.now() - 7200000).toISOString() },
    { id: "audit-2", userId: "u-maint", action: "Updated complaint", details: "Network drops during afternoon lab sessions", createdAt: new Date(Date.now() - 10800000).toISOString() },
    { id: "audit-3", userId: "u-coordinator", action: "Published event", details: "Future Forum 2026", createdAt: new Date(Date.now() - 86400000).toISOString() }
  ],
  announcements: [],
  messages: [],
  leaveRequests: [],
  escalations: [],
  securityReports: [],
  responsibilities: [],
  usedTokens: [],
  settings: [{ id: "campus", campusLat: 12.9716, campusLng: 77.5946, geofenceRadiusM: 650, repeatLateThreshold: 3, seedVersion: SEED_VERSION }]
};

function load() {
  try { return JSON.parse(localStorage.getItem(DB_KEY) || "null"); } catch { return null; }
}
function save(db) { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
let remoteReady = false;
let remoteQueue = Promise.resolve();

function withoutPasswords(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return record;
  const { password: _password, ...safeRecord } = record;
  return safeRecord;
}

function sanitizedDatabase(db) {
  return {
    ...db,
    users: (db.users || []).map(withoutPasswords)
  };
}

function recordsForRemote(db) {
  return Object.entries(db).flatMap(([collection, records]) =>
    Array.isArray(records)
      ? records.map((record) => ({ collection, id: record.id, data: collection === "users" ? withoutPasswords(record) : record }))
      : []
  );
}

function reportRemoteError(error) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("campussphere:sync-error", {
      detail: { message: error?.message || "Could not save your changes to Supabase." }
    }));
  }
}

function queueRemoteWrite(operation) {
  if (!supabase || !remoteReady) return;
  remoteQueue = remoteQueue
    .then(operation)
    .then(({ error }) => { if (error) throw error; })
    .catch(reportRemoteError);
}

async function uploadSeed(db) {
  const records = recordsForRemote(db);
  await uploadRows(records);
}

async function uploadRows(records) {
  for (let i = 0; i < records.length; i += 500) {
    const { error } = await supabase.from("campus_records").upsert(records.slice(i, i + 500), {
      onConflict: "collection,id"
    });
    if (error) throw error;
  }
}

function migrateSeed(db) {
  const currentSettings = (db.settings || []).find((item) => item.id === "campus");
  if ((currentSettings?.seedVersion || 0) >= SEED_VERSION) return [];
  const added = [];
  for (const [collection, seedRecords] of Object.entries(seedData)) {
    if (!Array.isArray(seedRecords)) continue;
    db[collection] = db[collection] || [];
    const existingIds = new Set(db[collection].map((record) => record.id));
    for (const record of seedRecords) {
      if (!existingIds.has(record.id)) {
        db[collection].push(structuredClone(record));
        added.push({ collection, id: record.id, data: collection === "users" ? withoutPasswords(record) : record });
      }
    }
  }
  const index = db.settings.findIndex((item) => item.id === "campus");
  if (index >= 0) {
    db.settings[index] = { ...db.settings[index], seedVersion: SEED_VERSION };
    added.push({ collection: "settings", id: "campus", data: db.settings[index] });
  }
  return added;
}

export function initializeDatabase() {
  const db = load();
  if (!db) {
    save(structuredClone(seedData));
    return;
  }
  if (migrateSeed(db).length) save(db);
}
export function getAll(collection) { initializeDatabase(); const db = load(); return Array.isArray(db?.[collection]) ? db[collection] : []; }
export async function initializeRemoteDatabase() {
  initializeDatabase();
  if (!supabase) return load();

  const { data, error } = await supabase.from("campus_records").select("collection,id,data");
  if (error) throw error;
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const email = sessionData.session?.user?.email?.toLowerCase();

  const isEmpty = !data?.length;
  if (isEmpty) {
    await uploadSeed(sanitizedDatabase(structuredClone(seedData)));
  }
  const { data: visibleRows, error: visibleRowsError } = isEmpty
    ? await supabase.from("campus_records").select("collection,id,data")
    : { data, error: null };
  if (visibleRowsError) throw visibleRowsError;
  const db = Object.fromEntries(Object.keys(seedData).map((collection) => [collection, []]));
  for (const row of visibleRows || []) {
    if (Array.isArray(db[row.collection])) db[row.collection].push(row.data);
  }
  const currentUser = db.users.find((item) => item.email.toLowerCase() === email);
  if (!isEmpty && ["Super Admin", "Campus Administrator"].includes(currentUser?.role)) {
    const migratedRecords = migrateSeed(db);
    if (migratedRecords.length) await uploadRows(migratedRecords);
  }

  const { error: bootstrapError } = await supabase.rpc("complete_campus_bootstrap");
  if (bootstrapError) throw bootstrapError;
  save(db);
  remoteReady = true;
  return db;
}
export async function consumeOneTimeToken(token, metadata) {
  const db = load() || structuredClone(seedData);
  if ((db.usedTokens || []).some((record) => record.id === token)) return false;
  const record = { id: token, ...metadata };
  if (supabase && remoteReady) {
    const { error } = await supabase.from("campus_records").insert({
      collection: "usedTokens",
      id: token,
      data: record
    });
    if (error?.code === "23505") return false;
    if (error) throw error;
  }
  db.usedTokens = [...(db.usedTokens || []), record];
  save(db);
  return true;
}
export function getById(collection, id) { return getAll(collection).find((item) => item.id === id) || null; }
export function insert(collection, item) {
  initializeDatabase();
  const db = load();
  const record = { ...item, id: item.id || `${collection.slice(0, -1)}-${crypto.randomUUID()}` };
  db[collection] = [...(db[collection] || []), record]; save(db);
  const safeRecord = collection === "users" ? withoutPasswords(record) : record;
  queueRemoteWrite(() => supabase.from("campus_records").upsert({ collection, id: record.id, data: safeRecord }, { onConflict: "collection,id" }));
  return record;
}
export function insertIfAbsent(collection, item) {
  initializeDatabase();
  const db = load();
  const existing = (db[collection] || []).find((record) => record.id === item.id);
  if (existing) return existing;
  const record = { ...item };
  db[collection] = [...(db[collection] || []), record]; save(db);
  const safeRecord = collection === "users" ? withoutPasswords(record) : record;
  if (supabase && remoteReady) {
    remoteQueue = remoteQueue
      .then(async () => {
        const { error } = await supabase.from("campus_records").insert({
          collection, id: record.id, data: safeRecord
        });
        if (error?.code === "23505") return;
        if (error) throw error;
      })
      .catch(reportRemoteError);
  }
  return record;
}
export function update(collection, id, changes) {
  initializeDatabase();
  const db = load(), index = (db[collection] || []).findIndex((item) => item.id === id);
  if (index < 0) throw new Error(`${collection} record not found.`);
  db[collection][index] = { ...db[collection][index], ...changes }; save(db);
  const record = db[collection][index];
  const safeRecord = collection === "users" ? withoutPasswords(record) : record;
  queueRemoteWrite(() => supabase.from("campus_records").upsert({ collection, id, data: safeRecord }, { onConflict: "collection,id" }));
  return record;
}
export function remove(collection, id) {
  initializeDatabase(); const db = load(), before = db[collection] || [];
  db[collection] = before.filter((item) => item.id !== id); save(db);
  queueRemoteWrite(() => supabase.from("campus_records").delete().eq("collection", collection).eq("id", id));
  return before.length !== db[collection].length;
}
export function query(collection, predicate) { return getAll(collection).filter(predicate); }
export function resetDemoData() {
  const db = supabase ? sanitizedDatabase(structuredClone(seedData)) : structuredClone(seedData);
  save(db);
  if (supabase && remoteReady) {
    queueRemoteWrite(async () => {
      const { error: resetError } = await supabase.rpc("reset_campus_demo");
      if (resetError) return { error: resetError };
      await uploadSeed(db);
      return supabase.rpc("complete_campus_bootstrap");
    });
  }
}
export const sessionStore = {
  read() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } },
  write(session) { localStorage.setItem(SESSION_KEY, JSON.stringify(session)); },
  clear() { localStorage.removeItem(SESSION_KEY); }
};
export const themeStore = {
  read() {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === "light" || saved === "dark") return saved;
    return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  },
  write(theme) { localStorage.setItem(THEME_KEY, theme); }
};
initializeDatabase();
