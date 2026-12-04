import React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MapContainer, TileLayer, Circle, Marker, useMapEvents } from "react-leaflet";
import L from "leaflet";
import { format } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarDays, Download, Plus, Search, Users, DoorOpen, Clock3, Wrench, Shield, CalendarCheck, Building2, FileText, Check, X, MapPin, RotateCcw, Camera, CheckCircle2, Star, Printer, List, LayoutGrid, Filter, UserPlus, ClipboardCheck, ScanLine } from "lucide-react";
import { getAll, getById, insert, remove, update, resetDemoData, themeStore } from "./data/db.js";
import { isSupabaseConfigured, supabase } from "./data/supabase.js";
import { projectInfo } from "./config/projectInfo.js";
import { saveDepartment, saveUser, createUserAccount, deleteUser } from "./services/users.js";
import { deleteVenue, findFreeVenues, saveVenue } from "./services/classrooms.js";
import { cancelBooking, decideBooking, requestBooking } from "./services/bookings.js";
import { recordLate, returnStudentId } from "./services/latecomers.js";
import { raiseComplaint, updateComplaint } from "./services/complaints.js";
import { decidePass, requestPass, rotatingPassToken, scanPass } from "./services/gatepasses.js";
import { completeEvent as finishEvent, createEvent, decideEvent, markAttendance, registerForEvent, saveFeedback } from "./services/events.js";
import { audit, csvDownload, getDepartmentName, haversine, notify, venueClash } from "./utils/index.js";
import { Badge, Button, Card, DataTable, Input, Modal, PageHeading, SearchBox, Select, StatCard, TextArea, Timeline, Stepper, ProgressRing } from "./components.jsx";
import { canAccessModule, canViewAuditLogs, isAdministrator } from "./services/authorization.js";

const today = () => new Date().toISOString().slice(0, 10);
const users = () => getAll("users");
const personName = (id) => users().find((x) => x.id === id)?.name || "Unknown";
const venueName = (id) => getAll("venues").find((x) => x.id === id)?.name || "—";
const isAdmin = (role) => ["Super Admin", "Campus Administrator"].includes(role);
const canManage = (role) => ["Super Admin", "Campus Administrator"].includes(role);
const canRecordLate = (role) => ["Super Admin", "Campus Administrator", "HOD"].includes(role);
const isApprover = (role) => ["Super Admin", "Campus Administrator", "HOD"].includes(role);
const canApprovePass = (role) => ["Super Admin", "HOD"].includes(role);
const chartColors = ["#6c5ce7", "#00a990", "#ff8a5b", "#4b78d2", "#dbaf3d"];
const showDate = (d) => d ? format(new Date(`${d.slice(0, 10)}T00:00:00`), "MMM d, yyyy") : "—";
const initials = (name = "") => name.split(" ").map((x) => x[0]).slice(0, 2).join("");
function refreshNow(refresh) { refresh(); }

export function HomeScreen({ user, refresh }) {
  const allLate = canAccessModule(user.role, "latecomers") ? getAll("lateRecords").filter((x) => !["HOD", "Faculty/Staff"].includes(user.role) || x.departmentId === user.departmentId) : [];
  const complaints = getAll("complaints").filter((x) =>
    user.role === "Student" || user.role === "Faculty/Staff" ? x.raisedBy === user.id :
      user.role === "Maintenance Staff" ? x.assignedTo === user.id :
        user.role === "HOD" ? x.departmentId === user.departmentId : true
  );
  const passes = getAll("gatePasses").filter((x) => {
    if (["Student", "Faculty/Staff"].includes(user.role)) return x.studentId === user.id;
    if (!canAccessModule(user.role, "gatepasses")) return false;
    if (user.role === "HOD") return users().find((person) => person.id === x.studentId)?.departmentId === user.departmentId;
    if (user.role === "Security Personnel") return ["approved", "out", "completed"].includes(x.status);
    return true;
  });
  const events = getAll("events").filter((x) => {
    if (user.role === "Student") return x.status === "approved" || getAll("registrations").some((r) => r.eventId === x.id && r.studentId === user.id);
    if (user.role === "HOD") return x.departmentId === user.departmentId;
    return true;
  });
  const bookings = canAccessModule(user.role, "bookings") ? getAll("bookings") : [];
  const venues = canAccessModule(user.role, "classrooms") ? getAll("venues") : [];
  const todayLate = allLate.filter((x) => x.date === today());
  const outside = passes.filter((x) => x.status === "out");
  const upcoming = events.filter((x) => x.status === "approved" && x.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  const now = new Date(), time = now.toTimeString().slice(0, 5);
  const free = venues.filter((v) => v.status === "available" && !bookings.some((b) => b.venueId === v.id && b.status === "approved" && b.date === today() && b.startTime <= time && b.endTime > time) && !events.some((e) => e.venueId === v.id && e.status === "approved" && e.date === today() && e.startTime <= time && e.endTime > time));
  const relevantStats = [
    { label: "Pending approvals", value: bookings.filter((x) => x.status.startsWith("pending") && (user.role === "Super Admin" || user.role === "Campus Administrator" && (x.status === "pending_admin" || getAll("escalations").some((e) => e.recordId === x.id && e.recordType === "Hall booking" && e.status === "open")) || user.role === "HOD" && x.status === "pending_hod" && users().find((u) => u.id === x.requestedBy)?.departmentId === user.departmentId)).length + events.filter((x) => x.status.startsWith("pending") && (user.role === "Super Admin" || user.role === "Campus Administrator" && (x.status === "pending_admin" || getAll("escalations").some((e) => e.recordId === x.id && e.recordType === "Event proposal" && e.status === "open")) || user.role === "HOD" && x.status === "pending_hod" && x.departmentId === user.departmentId)).length + passes.filter((x) => x.status === "pending" && (user.role === "Super Admin" || user.role === "HOD" && users().find((u) => u.id === x.studentId)?.departmentId === user.departmentId)).length, note: "Requests awaiting your review", icon: ClipboardCheck, tone: "purple", roles: ["Super Admin", "Campus Administrator", "HOD"] },
    { label: "Today's late arrivals", value: todayLate.length, note: "Reported today", icon: Clock3, tone: "orange", module: "latecomers" },
    { label: user.role === "Student" ? "My complaints" : "Open complaints", value: complaints.filter((x) => x.status !== "resolved").length, note: user.role === "Student" ? "Raised by you" : "Facilities & support", icon: Wrench, tone: "teal", module: "complaints" },
    { label: "Outside campus", value: outside.length, note: "Active gate passes", icon: Shield, tone: "blue", roles: ["Super Admin", "Campus Administrator", "HOD", "Security Personnel"] },
    { label: "Upcoming events", value: upcoming.length, note: "Approved events", icon: CalendarDays, tone: "purple", module: "events" },
    { label: "Free rooms now", value: free.length, note: "Available venues", icon: DoorOpen, tone: "teal", module: "classrooms" }
  ].filter((x) => (!x.roles || x.roles.includes(user.role)) && (!x.module || canAccessModule(user.role, x.module)));
  const byDepartment = getAll("departments").map((d) => ({ name: d.name, late: allLate.filter((x) => x.departmentId === d.id).length }));
  const complaintChart = ["open", "assigned", "in_progress", "resolved"].map((status) => ({ name: status.replace("_", " "), value: complaints.filter((x) => x.status === status).length }));
  const weekly = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(Date.now() - (6 - i) * 86400000);
    const dateString = date.toISOString().slice(0, 10);
    return { day: date.toLocaleDateString(undefined, { weekday: "short" }), exits: passes.filter((p) => p.actualExit?.slice(0, 10) === dateString).length, returns: passes.filter((p) => p.actualReturn?.slice(0, 10) === dateString).length };
  });
  const quick = [
    ...(canRecordLate(user.role) ? [{ label: "Record late arrival", to: "/latecomers", icon: Clock3 }] : []),
    ...(user.role === "Student" ? [{ label: "Request gate pass", to: "/gate-passes", icon: Shield }] : []),
    ...(canAccessModule(user.role, "classrooms") ? [{ label: "Find a classroom", to: "/classrooms", icon: DoorOpen }] : []),
    ...(canAccessModule(user.role, "complaints") && user.role !== "Maintenance Staff" ? [{ label: "Raise a complaint", to: "/complaints", icon: Wrench }] : []),
    ...(canAccessModule(user.role, "events") ? [{ label: "Explore events", to: "/events", icon: CalendarDays }] : []),
    ...(["Faculty/Staff", "Event Coordinator"].includes(user.role) ? [{ label: "Request a hall", to: "/bookings", icon: Building2 }] : [])
  ];
  const activity = canViewAuditLogs(user.role) ? getAll("auditLogs").slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6) : [];
  return <><PageHeading eyebrow={`GOOD ${new Date().getHours() < 12 ? "MORNING" : "AFTERNOON"}, ${user.name.split(" ")[0].toUpperCase()}`} title="Your campus, at a glance" description="A clear view of today's operations and what needs your attention." />
    <div className="stat-grid">{relevantStats.map((item) => <StatCard key={item.label} {...item} />)}</div>
    <div className="two-col"><div className="stack">
      {canAccessModule(user.role, "latecomers") && <Card className="section-card"><div className="section-title"><div><h2>Campus pulse</h2><p>Late arrivals by department</p></div><Link className="text-button" to="/latecomers">View report →</Link></div><div style={{ height: 220 }}><ResponsiveContainer><BarChart data={byDepartment}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" /><XAxis dataKey="name" tick={{ fontSize: 10, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="late" fill="#6c5ce7" radius={[7, 7, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>}
      {canAccessModule(user.role, "gatepasses") && <Card className="section-card"><div className="section-title"><div><h2>Gate activity</h2><p>Campus entries & exits · last 7 days</p></div></div><div style={{ height: 205 }}><ResponsiveContainer><AreaChart data={weekly}><defs><linearGradient id="exitGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#6c5ce7" stopOpacity={.3} /><stop offset="100%" stopColor="#6c5ce7" stopOpacity={0} /></linearGradient></defs><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" /><XAxis dataKey="day" tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip /><Area type="monotone" dataKey="exits" stroke="#6c5ce7" fill="url(#exitGradient)" strokeWidth={2} /><Line type="monotone" dataKey="returns" stroke="#00a990" strokeWidth={2} dot={false} /></AreaChart></ResponsiveContainer></div></Card>}
    </div><div className="stack">
      {canAccessModule(user.role, "complaints") && <Card className="section-card"><div className="section-title"><div><h2>Complaint status</h2><p>{user.role === "Student" ? "Your submitted requests" : "Facilities requests"}</p></div></div><div style={{ height: 190, position: "relative" }}><ResponsiveContainer><PieChart><Pie data={complaintChart} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={4}>{complaintChart.map((entry, i) => <Cell key={entry.name} fill={chartColors[i]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer><div className="donut-label"><strong>{complaints.length}</strong><small>total</small></div></div><div className="chart-legend">{complaintChart.map((x, i) => <span key={x.name}><i style={{ background: chartColors[i] }} />{x.name} <b>{x.value}</b></span>)}</div></Card>}
      <Card className="section-card"><div className="section-title"><div><h2>Quick actions</h2><p>Get where you need to go</p></div></div><div className="quick-actions">{quick.map((x) => <Link key={x.label} to={x.to}><x.icon size={16} />{x.label}</Link>)}</div></Card>
      {canViewAuditLogs(user.role) && <Card className="section-card"><div className="section-title"><div><h2>Recent activity</h2><p>Latest campus updates</p></div></div>{activity.map((x) => <div className="feed-row" key={x.id}><span className="feed-dot" /><div><strong>{x.action}</strong><p>{x.details}</p><small>{personName(x.userId)} · {new Date(x.createdAt).toLocaleString()}</small></div></div>)}{!activity.length && <div className="empty-state">No recent updates yet.</div>}</Card>}
    </div></div>
  </>;
}

export function UsersScreen({ user, toast, refresh }) {
  const [tab, setTab] = React.useState("People"), [search, setSearch] = React.useState(""), [modal, setModal] = React.useState(null), [error, setError] = React.useState("");
  const userRows = users().filter((x) => `${x.name} ${x.email} ${x.registerNo} ${x.role}`.toLowerCase().includes(search.toLowerCase()));
  const pendingRows = userRows.filter((x) => x.status === "pending");
  const approvedRows = userRows.filter((x) => x.status !== "pending");
  const deptRows = getAll("departments").filter((x) => x.name.toLowerCase().includes(search.toLowerCase()));
  async function submit(e) {
    e.preventDefault(); const data = Object.fromEntries(new FormData(e.currentTarget));
    try { if (tab === "People") { const profile = { ...data, id: modal?.id, phone: data.phone || "" }; if (modal?.id) saveUser(profile, user); else await createUserAccount(profile, user); } else saveDepartment({ ...data, id: modal?.id }, user); toast(`${tab === "People" ? "Person" : "Department"} saved.`); setModal(null); setError(""); refresh(); }
    catch (err) { setError(err.message); }
  }
  return <><PageHeading eyebrow="CAMPUS DIRECTORY" title="People & departments" description="Manage the people and academic units that make campus work." actions={<Button onClick={() => setModal({})}><Plus size={15} /> Add {tab === "People" || tab === "Sign-ups" ? "person" : "department"}</Button>} />
    <div className="toolbar"><div className="switch-tabs">{["People", "Departments", "Sign-ups"].map((x) => <button key={x} className={tab === x ? "active" : ""} onClick={() => { setTab(x); setSearch(""); }}>{x}{x === "Sign-ups" && pendingRows.length ? ` · ${pendingRows.length}` : ""}</button>)}</div><div className="topbar-spacer" /><SearchBox value={search} onChange={setSearch} placeholder={`Search ${tab.toLowerCase()}...`} /></div>
    <Card className="section-card">{tab === "People" ? <DataTable rows={approvedRows} columns={[
      { key: "name", label: "Name", render: (x) => <div className="person-cell"><span className="mini-avatar">{initials(x.name)}</span><span><strong>{x.name}</strong><small>{x.email}</small></span></div> },
      { key: "role", label: "Role", render: (x) => <Badge>{x.role}</Badge> },
      { key: "departmentId", label: "Department", render: (x) => getDepartmentName(x.departmentId) },
      { key: "registerNo", label: "Register no." },
      { key: "actions", label: "", render: (x) => <div className="row-actions"><button className="text-button" onClick={() => setModal(x)}>Edit</button><button className="text-button danger-text" onClick={() => { if (window.confirm(`Remove ${x.name}?`)) { try { deleteUser(x.id, user); refresh(); toast("Person removed."); } catch (error) { toast(error.message, "error"); } } }}>Remove</button></div> }
    ]} empty="No people match your search." /> : tab === "Departments" ? <DataTable rows={deptRows} columns={[
      { key: "name", label: "Department", render: (x) => <strong>{x.name}</strong> },
      { key: "people", label: "People", render: (x) => users().filter((u) => u.departmentId === x.id).length },
      { key: "actions", label: "", render: (x) => <button className="text-button" onClick={() => setModal(x)}>Edit name</button> }
    ]} empty="No departments match your search." /> : <DataTable rows={pendingRows} columns={[
      { key: "name", label: "Applicant", render: (x) => <div className="person-cell"><span className="mini-avatar">{initials(x.name)}</span><span><strong>{x.name}</strong><small>{x.email}</small></span></div> },
      { key: "role", label: "Requested role", render: (x) => <Badge status="pending">{x.role}</Badge> },
      { key: "departmentId", label: "Department", render: (x) => getDepartmentName(x.departmentId) },
      { key: "registerNo", label: "Register / staff no." },
      { key: "actions", label: "", render: (x) => <div className="row-actions"><button className="text-button" onClick={() => { update("users", x.id, { status: "approved" }); audit(user.id, "Approved sign-up", x.name); toast(`${x.name} approved.`); refresh(); }}>Approve</button><button className="text-button danger-text" onClick={() => { update("users", x.id, { status: "rejected" }); audit(user.id, "Rejected sign-up", x.name); toast(`${x.name} rejected.`); refresh(); }}>Reject</button></div> }
    ]} empty="No pending sign-ups." />}</Card>
    {modal && <Modal title={`${modal.id ? "Edit" : "Add"} ${tab === "People" ? "person" : "department"}`} onClose={() => setModal(null)}>
      {error && <div className="error-box">{error}</div>}<form onSubmit={submit}><div className="form-grid">{tab === "People" ? <>
        <Input label="Full name" name="name" defaultValue={modal.name} required /><Input label="Email" name="email" type="email" defaultValue={modal.email} required />
        <Select label="Role" name="role" defaultValue={modal.role || "Student"}>{["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"].map((r) => <option key={r}>{r}</option>)}</Select>
        <Select label="Department" name="departmentId" defaultValue={modal.departmentId || getAll("departments")[0]?.id}>{getAll("departments").map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        <Input label="Register / staff number" name="registerNo" defaultValue={modal.registerNo} required /><Input label="Phone" name="phone" defaultValue={modal.phone} />
        {!modal.id ? <Input label="Initial password (minimum 10 characters)" name="password" type="password" minLength={10} required /> : !isSupabaseConfigured && <Input label="New password (optional, minimum 10 characters)" name="password" type="password" minLength={10} />}
      </> : <Input label="Department name" name="name" defaultValue={modal.name} required />}</div><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save changes</Button></div></form>
    </Modal>}
  </>;
}

export function DirectoryScreen({ user }) {
  const [query, setQuery] = React.useState("");
  const rows = users().filter((person) =>
    (user.role !== "HOD" || person.departmentId === user.departmentId) &&
    (user.role !== "HOD" || ["Student", "Faculty/Staff"].includes(person.role)) &&
    person.role !== "Super Admin" &&
    `${person.name} ${person.role} ${person.registerNo || ""} ${getDepartmentName(person.departmentId)}`
      .toLowerCase().includes(query.toLowerCase())
  );
  return <>
    <PageHeading eyebrow="CAMPUS DIRECTORY" title="People directory" description={user.role === "HOD" ? `Read-only students and Faculty/Staff in ${getDepartmentName(user.departmentId)}.` : "Read-only campus people directory. Department records and account administration are restricted."} />
    <Card className="section-card">
      <div className="toolbar"><SearchBox value={query} onChange={setQuery} placeholder="Search name, role, ID or department..." /></div>
      <DataTable rows={rows} columns={[
        { key: "name", label: "Name", render: (person) => <strong>{person.name}</strong> },
        { key: "role", label: "Role", render: (person) => <Badge>{person.role}</Badge> },
        { key: "departmentId", label: "Department", render: (person) => getDepartmentName(person.departmentId) },
        { key: "registerNo", label: "Register / staff ID", render: (person) => person.registerNo || "—" }
      ]} empty="No people match your search." />
    </Card>
  </>;
}

function currentAvailability(venue) {
  if (venue.status === "maintenance") return { label: "Under maintenance", status: "maintenance" };
  const now = new Date(), time = now.toTimeString().slice(0, 5), date = today();
  const slots = [
    ...getAll("bookings").filter((x) => x.venueId === venue.id && x.status === "approved" && x.date === date),
    ...getAll("events").filter((x) => x.venueId === venue.id && x.status === "approved" && x.date === date)
  ].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const occupied = slots.find((x) => x.startTime <= time && x.endTime > time);
  return occupied ? { label: `Occupied until ${occupied.endTime}`, status: "in_progress" } : { label: "Free now", status: "free_now" };
}
const roomFacilities = ["Smart board", "Projector", "Wi-Fi", "AC", "PC lab", "Mic system"];

export function ClassroomsScreen({ user, toast, refresh }) {
  const editable = canManage(user.role), deletable = isAdministrator(user.role), [view, setView] = React.useState("Grid"), [type, setType] = React.useState("all");
  const [floor, setFloor] = React.useState("all"), [minimum, setMinimum] = React.useState(""), [facilityFilter, setFacilityFilter] = React.useState("all");
  const [search, setSearch] = React.useState(""), [modal, setModal] = React.useState(null), [finder, setFinder] = React.useState(false), [found, setFound] = React.useState(null);
  const [selectedFacilities, setSelectedFacilities] = React.useState([]);
  const [, setClock] = React.useState(Date.now());
  React.useEffect(() => { const timer = setInterval(() => setClock(Date.now()), 30000); return () => clearInterval(timer); }, []);
  const venues = getAll("venues").filter((x) => (type === "all" || x.type === type) && (floor === "all" || String(x.floor) === floor) && x.capacity >= Number(minimum || 0) && (facilityFilter === "all" || x.facilities.includes(facilityFilter)) && `${x.name} ${x.roomNo}`.toLowerCase().includes(search.toLowerCase()));
  const floors = [...new Set(getAll("venues").map((x) => x.floor))].sort();
  function openEditor(venue = {}) { setSelectedFacilities(venue.facilities || []); setModal(venue); }
  function submit(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const data = { name: f.get("name"), roomNo: f.get("roomNo"), type: f.get("type"), floor: Number(f.get("floor")), capacity: Number(f.get("capacity")), facilities: selectedFacilities };
    try { saveVenue({ ...data, id: modal.id, status: modal.status || "available" }, user); toast("Venue saved."); setModal(null); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  function runFinder(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    setFound(findFreeVenues({ capacity: f.get("capacity"), facilities: f.getAll("facility"), date: f.get("date"), startTime: f.get("start"), endTime: f.get("end") }));
  }
  return <><PageHeading eyebrow="CAMPUS SPACES" title="Classroom information" description="Find the right room for every idea, on every floor." actions={<><Button variant="secondary" onClick={() => { setFinder(true); setFound(null); }}><Search size={15} /> Find a free room</Button>{editable && <Button onClick={() => openEditor()}><Plus size={15} /> Add venue</Button>}</>} />
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search rooms..." /><Select label="Venue type" value={type} onChange={(e) => setType(e.target.value)}><option value="all">All types</option><option value="classroom">Classrooms</option><option value="lab">Labs</option><option value="hall">Halls</option></Select>
      <Select label="Floor" value={floor} onChange={(e) => setFloor(e.target.value)}><option value="all">All floors</option>{floors.map((x) => <option key={x} value={x}>Floor {x}</option>)}</Select>
      <Input label="Min capacity" type="number" min="0" placeholder="Any" value={minimum} onChange={(e) => setMinimum(e.target.value)} />
      <Select label="Facility" value={facilityFilter} onChange={(e) => setFacilityFilter(e.target.value)}><option value="all">Any facility</option>{roomFacilities.map((x) => <option key={x}>{x}</option>)}</Select>
      <div className="switch-tabs">{["Grid", "Table"].map((x) => <button key={x} className={view === x ? "active" : ""} onClick={() => setView(x)}>{x}</button>)}</div></div>
    <div className="campus-summary"><span><strong>{venues.length}</strong> spaces shown</span><span>{venues.filter((x) => x.status === "maintenance").length} under maintenance</span></div>
    {view === "Table" ? <Card className="section-card"><DataTable rows={venues} columns={[
      { key: "name", label: "Space", render: (x) => <div><strong>{x.name}</strong><small className="muted" style={{ display: "block" }}>{x.type} · Room {x.roomNo}</small></div> },
      { key: "floor", label: "Floor", render: (x) => `Floor ${x.floor}` }, { key: "capacity", label: "Capacity", render: (x) => `${x.capacity} seats` },
      { key: "facilities", label: "Facilities", render: (x) => x.facilities.join(", ") },
      { key: "status", label: "Availability", render: (x) => { const a = currentAvailability(x); return <Badge status={a.status}>{a.label}</Badge>; } },
      { key: "actions", label: "", render: (x) => editable && <div className="row-actions"><button className="text-button" onClick={() => openEditor(x)}>Edit</button>{deletable && <button className="text-button danger-text" onClick={() => { try { deleteVenue(x.id, user); toast("Venue removed."); refresh(); } catch (e) { toast(e.message, "error"); } }}>Delete</button>}</div> }
    ]} empty="No spaces match these filters." /></Card> :
      floors.filter((f) => venues.some((v) => v.floor === f)).map((f) => <section key={f} className="floor-section"><div className="section-title"><h2>Floor {f}</h2><span className="muted tiny">{venues.filter((x) => x.floor === f).length} spaces</span></div><div className="venue-grid">{venues.filter((x) => x.floor === f).map((venue) => {
        const availability = currentAvailability(venue);
        return <Card className="venue-card" key={venue.id}><div className="venue-card-head"><span className={`venue-type-icon ${venue.type}`}><Building2 size={17} /></span><Badge status={availability.status}>{availability.label}</Badge></div><h3>{venue.name}</h3><span className="muted tiny">{venue.type} · Room {venue.roomNo}</span><div className="venue-meta"><span><Users size={12} /> {venue.capacity} seats</span><span><Building2 size={12} /> Floor {venue.floor}</span></div><div className="facility-list">{venue.facilities.map((x) => <span className="facility" key={x}>{x}</span>)}</div>{editable && <div className="card-actions"><button className="text-button" onClick={() => openEditor(venue)}>Edit</button>{deletable && <button className="text-button danger-text" onClick={() => { try { deleteVenue(venue.id, user); toast("Venue removed."); refresh(); } catch (e) { toast(e.message, "error"); } }}>Delete</button>}</div>}</Card>;
      })}</div></section>)}
    {modal && <Modal title={`${modal.id ? "Edit" : "Add"} venue`} onClose={() => setModal(null)}><form onSubmit={submit}><div className="form-grid">
      <Input label="Venue name" name="name" defaultValue={modal.name} required /><Input label="Room number" name="roomNo" defaultValue={modal.roomNo} required />
      <Select label="Type" name="type" defaultValue={modal.type || "classroom"}><option value="classroom">Classroom</option><option value="lab">Lab</option><option value="hall">Hall</option></Select>
      <Input label="Floor" name="floor" type="number" min="0" defaultValue={modal.floor || 1} required /><Input label="Capacity" name="capacity" type="number" min="1" defaultValue={modal.capacity || 40} required />
      <div className="span-2"><span className="field-label">Facilities</span><div className="facility-checks">{roomFacilities.map((f) => <label className="check-row" key={f}><input type="checkbox" checked={selectedFacilities.includes(f)} onChange={(e) => setSelectedFacilities(e.target.checked ? [...selectedFacilities, f] : selectedFacilities.filter((x) => x !== f))} />{f}</label>)}</div></div>
      </div><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save venue</Button></div></form></Modal>}
    {finder && <Modal title="Find a free room" onClose={() => setFinder(false)}><p className="muted small">Find spaces that match your group and have no approved booking or event during your time.</p><form onSubmit={runFinder}><div className="form-grid">
      <Input label="Minimum capacity" type="number" name="capacity" min="1" defaultValue="30" required /><Input label="Date" type="date" name="date" defaultValue={today()} required />
      <Input label="From" type="time" name="start" defaultValue="10:00" required /><Input label="Until" type="time" name="end" defaultValue="11:00" required />
      <div className="span-2"><span className="field-label">Required facilities</span><div className="facility-checks">{roomFacilities.map((f) => <label className="check-row" key={f}><input type="checkbox" name="facility" value={f} />{f}</label>)}</div></div>
      </div><div className="form-actions"><Button type="submit"><Search size={14} /> Search availability</Button></div></form>
      {found && <div className="finder-results"><h3>{found.length} matching spaces</h3>{found.map((v) => <div key={v.id} className="finder-result"><span><strong>{v.name}</strong><small>Floor {v.floor} · {v.capacity} seats</small></span><Badge status="free_now">Available</Badge></div>)}{!found.length && <div className="empty-state">No space meets those requirements at that time.</div>}</div>}
    </Modal>}
  </>;
}

export function BookingsScreen({ user, toast, refresh }) {
  const [tab, setTab] = React.useState(user.role === "HOD" ? "Department bookings" : "My bookings"), [requestOpen, setRequestOpen] = React.useState(false), [approval, setApproval] = React.useState(null), [remarks, setRemarks] = React.useState("");
  const [timelineVenue, setTimelineVenue] = React.useState(getAll("venues").find((x) => x.type === "hall")?.id || ""), [timelineDate, setTimelineDate] = React.useState(today());
  const venues = getAll("venues").filter((x) => x.type === "hall");
  const pendingForMe = (item) => (user.role === "HOD" && item.status === "pending_hod" && users().find((u) => u.id === item.requestedBy)?.departmentId === user.departmentId) ||
    (user.role === "Campus Administrator" && (item.status === "pending_admin" || getAll("escalations").some((e) => e.recordId === item.id && e.recordType === "Hall booking" && e.status === "open"))) ||
    (user.role === "Super Admin" && item.status.startsWith("pending"));
  const scopedBookings = getAll("bookings").filter((item) =>
    ["Super Admin", "Campus Administrator"].includes(user.role) ||
    user.role === "HOD" && users().find((person) => person.id === item.requestedBy)?.departmentId === user.departmentId ||
    item.requestedBy === user.id
  );
  const rows = scopedBookings.filter((x) => tab === "My bookings" ? x.requestedBy === user.id : tab === "Pending approvals" ? pendingForMe(x) : true)
    .sort((a, b) => b.date.localeCompare(a.date));
  function submit(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try { requestBooking({ venueId: f.get("venueId"), date: f.get("date"), startTime: f.get("startTime"), endTime: f.get("endTime"), purpose: f.get("purpose"), attendees: f.get("attendees") }, user); toast("Request sent to your HOD."); setRequestOpen(false); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  function decide(decision) {
    try { decideBooking(approval.id, decision, remarks, user); toast(decision === "approve" ? "Approval recorded." : "Request declined."); setApproval(null); setRemarks(""); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  const canRequest = ["Faculty/Staff", "HOD", "Event Coordinator"].includes(user.role);
  const bookingTabs = ["My bookings", ...(user.role === "HOD" ? ["Department bookings"] : ["Super Admin", "Campus Administrator"].includes(user.role) ? ["Campus bookings"] : []), ...(isApprover(user.role) ? ["Pending approvals"] : [])];
  const slots = [...getAll("bookings").filter((x) => x.venueId === timelineVenue && x.date === timelineDate && x.status === "approved").map((x) => ({ ...x, kind: "Booking" })),
    ...getAll("events").filter((x) => x.venueId === timelineVenue && x.date === timelineDate && x.status === "approved").map((x) => ({ ...x, purpose: x.title, kind: "Event" }))].sort((a, b) => a.startTime.localeCompare(b.startTime));
  return <><PageHeading eyebrow="SPACE PLANNING" title="Hall bookings" description="A clear approval path for the moments that bring campus together." actions={canRequest && <Button onClick={() => setRequestOpen(true)}><Plus size={15} /> Request a hall</Button>} />
    <div className="grid-2 booking-layout"><Card className="section-card"><div className="toolbar"><div className="switch-tabs">{bookingTabs.map((x) => <button key={x} className={tab === x ? "active" : ""} onClick={() => setTab(x)}>{x}</button>)}</div></div>
      <DataTable rows={rows} columns={[
        { key: "purpose", label: "Request", render: (x) => <div><strong>{x.purpose}</strong><small className="muted" style={{ display: "block" }}>{venueName(x.venueId)} · {showDate(x.date)}</small></div> },
        { key: "time", label: "Time", render: (x) => `${x.startTime}–${x.endTime}` },
        { key: "requestedBy", label: "Requested by", render: (x) => personName(x.requestedBy) },
        { key: "status", label: "Status", render: (x) => <Badge status={x.status}>{x.status.replaceAll("_", " ")}</Badge> },
        { key: "actions", label: "", render: (x) => <div className="row-actions">{pendingForMe(x) && <button className="text-button" onClick={() => { setApproval(x); setRemarks(x.remarks || ""); }}>Review</button>}{x.requestedBy === user.id && !["cancelled", "rejected"].includes(x.status) && x.date >= today() && <button className="text-button danger-text" onClick={() => { try { cancelBooking(x.id, user); toast("Booking cancelled."); refresh(); } catch (e) { toast(e.message, "error"); } }}>Cancel</button>}</div> }
      ]} empty="There are no bookings in this view." /></Card>
      <Card className="section-card"><div className="section-title"><div><h2>Day timeline</h2><p>Approved bookings and events by hall</p></div></div><div className="form-grid"><Select label="Hall" value={timelineVenue} onChange={(e) => setTimelineVenue(e.target.value)}>{venues.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select><Input label="Date" type="date" value={timelineDate} onChange={(e) => setTimelineDate(e.target.value)} /></div>
        <div className="day-timeline">{slots.map((x) => <div className="day-slot" key={`${x.id}-${x.kind}`}><span className="slot-time">{x.startTime}<small>{x.endTime}</small></span><div className={`slot-card ${x.kind.toLowerCase()}`}><Badge>{x.kind}</Badge><strong>{x.purpose}</strong><small>{x.attendees || "Event"} attendees · {personName(x.requestedBy || x.coordinatorId)}</small></div></div>)}{!slots.length && <div className="empty-state">No approved events or bookings on this day.</div>}</div>
      </Card>
    </div>
    {requestOpen && <Modal title="Request a hall" onClose={() => setRequestOpen(false)}><p className="muted small">Your department HOD reviews this request before it reaches Campus Administration.</p><form onSubmit={submit}><div className="form-grid"><Select label="Hall" name="venueId" required>{venues.map((x) => <option value={x.id} key={x.id}>{x.name} · {x.capacity} seats</option>)}</Select><Input label="Event date" name="date" type="date" min={today()} defaultValue={today()} required /><Input label="Start time" name="startTime" type="time" required /><Input label="End time" name="endTime" type="time" required /><Input label="Expected attendees" name="attendees" type="number" min="1" defaultValue="50" required /><Input label="Purpose" name="purpose" placeholder="e.g. Annual research symposium" required /></div><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setRequestOpen(false)}>Cancel</Button><Button type="submit">Send request</Button></div></form></Modal>}
    {approval && <Modal title="Review hall request" onClose={() => setApproval(null)}><div className="review-summary"><strong>{approval.purpose}</strong><p>{venueName(approval.venueId)} · {showDate(approval.date)} · {approval.startTime}–{approval.endTime}</p><small>{approval.attendees} attendees · Requested by {personName(approval.requestedBy)}</small></div><Stepper steps={["HOD review", "Campus admin", "Approved"]} current={approval.status === "pending_hod" ? 0 : approval.status === "pending_admin" ? 1 : 2} /><TextArea label="Remarks for requester" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Add helpful context (optional)" /><div className="form-actions"><Button variant="danger" onClick={() => decide("reject")}><X size={14} /> Decline</Button><Button onClick={() => decide("approve")}><Check size={14} /> Approve</Button></div></Modal>}
  </>;
}

export function LateScreen({ user, toast, refresh }) {
  const [modal, setModal] = React.useState(false), [search, setSearch] = React.useState(""), [department, setDepartment] = React.useState("all");
  const [cardStatus, setCardStatus] = React.useState("all"), [from, setFrom] = React.useState(""), [to, setTo] = React.useState("");
  const [studentSearch, setStudentSearch] = React.useState(""), [selected, setSelected] = React.useState(null);
  const departments = getAll("departments").filter((item) => user.role !== "HOD" || item.id === user.departmentId);
  const visibleLateRecords = getAll("lateRecords").filter((item) => user.role !== "HOD" || item.departmentId === user.departmentId);
  const records = visibleLateRecords.filter((x) => (user.role !== "Student" || x.studentId === user.id) &&
    (department === "all" || x.departmentId === department) && (!from || x.date >= from) && (!to || x.date <= to) &&
    (cardStatus === "all" || (cardStatus === "collected" ? x.idCollected && !x.idReturned : x.idReturned || !x.idCollected)) &&
    `${personName(x.studentId)} ${users().find((u) => u.id === x.studentId)?.registerNo || ""} ${x.reason}`.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  const month = today().slice(0, 7), threshold = getAll("settings")[0]?.repeatLateThreshold || 3;
  const monthCount = (id) => visibleLateRecords.filter((x) => x.studentId === id && x.date.slice(0, 7) === month).length;
  function submit(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try { recordLate({ studentId: f.get("studentId"), date: f.get("date"), time: f.get("time"), reason: f.get("reason"), idCollected: f.get("idCollected") === "on" }, user); toast("Late arrival recorded."); setModal(false); setSelected(null); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  const deptData = departments.map((d) => ({ name: d.name, late: visibleLateRecords.filter((x) => x.departmentId === d.id).length }));
  const monthlyData = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(); date.setMonth(date.getMonth() - (5 - index));
    const key = date.toISOString().slice(0, 7);
    return { month: date.toLocaleDateString(undefined, { month: "short" }), arrivals: visibleLateRecords.filter((x) => x.date.startsWith(key)).length };
  });
  const top = users().filter((x) => x.role === "Student" && (user.role !== "HOD" || x.departmentId === user.departmentId)).map((student) => ({ ...student, lateCount: visibleLateRecords.filter((x) => x.studentId === student.id).length })).filter((x) => x.lateCount).sort((a, b) => b.lateCount - a.lateCount).slice(0, 10);
  const canCreate = canRecordLate(user.role);
  return <><PageHeading eyebrow="STUDENT SERVICES" title={user.role === "Student" ? "My late arrivals" : "Late arrival register"} description={user.role === "Student" ? "Your recorded campus arrival history." : "A respectful, consistent record of arrivals and ID card returns."} actions={<>{canCreate && <Button onClick={() => { setSelected(null); setStudentSearch(""); setModal(true); }}><Plus size={15} /> Record arrival</Button>}<Button variant="secondary" onClick={() => window.print()}><Printer size={15} /> Print</Button><Button variant="secondary" onClick={() => csvDownload("late-arrivals.csv", [["Student", "Register no.", "Department", "Date", "Time", "Reason", "ID card", "Source"], ...records.map((x) => { const s = users().find((u) => u.id === x.studentId); return [s?.name, s?.registerNo, getDepartmentName(x.departmentId), x.date, x.time, x.reason, x.idReturned ? "Returned" : x.idCollected ? "Collected" : "Not collected", x.source]; })])}><Download size={15} /> Export CSV</Button></>} />
    <div className="stat-grid"><StatCard label="Arrivals this month" value={visibleLateRecords.filter((x) => x.date.startsWith(month)).length} icon={Clock3} tone="orange" note="Current month" /><StatCard label="ID cards to return" value={visibleLateRecords.filter((x) => x.idCollected && !x.idReturned).length} icon={ClipboardCheck} tone="purple" /><StatCard label="Repeat arrivals" value={new Set(visibleLateRecords.filter((x) => monthCount(x.studentId) >= threshold).map((x) => x.studentId)).size} icon={Users} tone="teal" note={`Threshold: ${threshold} / month`} /></div>
    <Card className="section-card"><div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search student, register no. or reason..." />{user.role !== "Student" && <Select label="Department" value={department} onChange={(e) => setDepartment(e.target.value)}><option value="all">All departments</option>{departments.map((d) => <option value={d.id} key={d.id}>{d.name}</option>)}</Select>}<Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} /><Select label="ID card status" value={cardStatus} onChange={(e) => setCardStatus(e.target.value)}><option value="all">All statuses</option><option value="collected">Collected</option><option value="returned">Returned / not held</option></Select></div>
      <DataTable rows={records} columns={[
        { key: "studentId", label: "Student", render: (x) => { const s = users().find((u) => u.id === x.studentId); return <div><strong>{s?.name}</strong><small className="muted" style={{ display: "block" }}>{s?.registerNo}</small></div>; } },
        { key: "departmentId", label: "Department", render: (x) => getDepartmentName(x.departmentId) },
        { key: "date", label: "Date & time", render: (x) => <>{showDate(x.date)}<small className="muted" style={{ display: "block" }}>{x.time}</small></> },
        { key: "reason", label: "Reason", render: (x) => <div>{x.reason}{monthCount(x.studentId) >= threshold && <Badge className="repeat-badge">Repeat offender</Badge>}</div> },
        { key: "idCollected", label: "ID card", render: (x) => x.idCollected ? x.idReturned ? <Badge status="resolved">Returned {x.returnedAt}</Badge> : <Badge status="pending">Collected</Badge> : <Badge>Not collected</Badge> },
        { key: "actions", label: "", render: (x) => canCreate && x.idCollected && !x.idReturned && <Button className="button-small" variant="ghost" onClick={() => { returnStudentId(x.id, user); toast("ID card marked as returned."); refresh(); }}>Return ID</Button> }
      ]} empty="No arrival records match your filters." /></Card>
    {user.role !== "Student" && <div className="grid-2 report-grid">
      <Card className="section-card"><div className="section-title"><div><h2>Department report</h2><p>Late arrivals by department</p></div></div><div style={{ height: 230 }}><ResponsiveContainer><BarChart data={deptData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" /><XAxis dataKey="name" tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="late" fill="#6c5ce7" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      <Card className="section-card"><div className="section-title"><div><h2>Monthly trend</h2><p>Last six months</p></div></div><div style={{ height: 230 }}><ResponsiveContainer><LineChart data={monthlyData}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" /><XAxis dataKey="month" tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip /><Line type="monotone" dataKey="arrivals" stroke="#00a990" strokeWidth={3} dot={{ r: 4 }} /></LineChart></ResponsiveContainer></div></Card>
      <Card className="section-card span-all"><div className="section-title"><div><h2>Most frequent arrivals</h2><p>Top 10 across all recorded dates</p></div></div><DataTable rows={top} columns={[{ key: "name", label: "Student" }, { key: "registerNo", label: "Register no." }, { key: "departmentId", label: "Department", render: (x) => getDepartmentName(x.departmentId) }, { key: "lateCount", label: "Late arrivals", render: (x) => <strong>{x.lateCount}</strong> }]} empty="No late arrivals recorded." /></Card>
    </div>}
    {modal && <Modal title="Record a late arrival" onClose={() => setModal(false)}><p className="muted small">Find a student by their name or register number. Department is filled from their profile.</p>
      <div className="field student-picker"><span>Find student</span><input value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} placeholder="Search name or register number..." /><div className="student-pick-results">{users().filter((x) => x.role === "Student" && (user.role !== "HOD" || x.departmentId === user.departmentId) && studentSearch && `${x.name} ${x.registerNo}`.toLowerCase().includes(studentSearch.toLowerCase())).slice(0, 5).map((x) => <button key={x.id} onClick={() => { setSelected(x); setStudentSearch(x.name); }}>{x.name} · {x.registerNo} <small>{getDepartmentName(x.departmentId)}</small></button>)}</div></div>
      {selected && <div className="selected-student"><span className="mini-avatar">{initials(selected.name)}</span><span><strong>{selected.name}</strong><small>{selected.registerNo} · {getDepartmentName(selected.departmentId)}</small></span><Check size={15} /></div>}
      <form onSubmit={submit}><input type="hidden" name="studentId" value={selected?.id || ""} /><div className="form-grid"><Input label="Date" type="date" name="date" defaultValue={today()} required /><Input label="Arrival time" type="time" name="time" defaultValue={new Date().toTimeString().slice(0, 5)} required /><Input label="Reason" name="reason" placeholder="Brief reason" required /><label className="check-row id-check"><input name="idCollected" type="checkbox" /> ID card collected</label></div><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setModal(false)}>Cancel</Button><Button type="submit" disabled={!selected}>Save arrival</Button></div></form>
    </Modal>}
  </>;
}

export function ComplaintsScreen({ user, toast, refresh }) {
  const [open, setOpen] = React.useState(false), [selected, setSelected] = React.useState(null), [search, setSearch] = React.useState("");
  const [completionEvidence, setCompletionEvidence] = React.useState(null);
  const [statusFilter, setStatusFilter] = React.useState("all"), [priorityFilter, setPriorityFilter] = React.useState("all"), [photo, setPhoto] = React.useState(null), [assignId, setAssignId] = React.useState(""), [assignDepartment, setAssignDepartment] = React.useState("");
  const allRecords = getAll("complaints");
  React.useEffect(() => {
    if (!isAdmin(user.role)) return;
    const stale = allRecords.filter((x) => ["high", "critical"].includes(x.priority) && x.status !== "resolved" && Date.now() - new Date(x.createdAt).getTime() > 86400000);
    stale.forEach((item) => {
      const marker = `overdue-notified-${item.id}`;
      if (!getAll("auditLogs").some((x) => x.details === marker)) {
        getAll("users").filter((x) => ["Campus Administrator", "Super Admin"].includes(x.role)).forEach((admin) => notify(admin.id, `Overdue ${item.priority} complaint: ${item.category}`, "/complaints"));
        audit(user.id, "Notified administrator of overdue complaint", marker);
      }
    });
  }, [allRecords.length, user.id, user.role]);
  const maintenance = users().filter((x) => x.role === "Maintenance Staff");
  const canManageComplaint = canManage(user.role), maintenanceRole = user.role === "Maintenance Staff";
  const canRaise = [...["Super Admin", "Campus Administrator", "Faculty/Staff", "Student"]].includes(user.role);
  const all = allRecords.filter((x) =>
    user.role === "Student" || user.role === "Faculty/Staff"
      ? x.raisedBy === user.id
      : maintenanceRole
        ? x.assignedTo === user.id
        : user.role === "HOD"
          ? x.departmentId === user.departmentId
          : true
  );
  const rows = all.filter((x) => (statusFilter === "all" || x.status === statusFilter) && (priorityFilter === "all" || x.priority === priorityFilter) && `${x.category} ${x.description} ${personName(x.raisedBy)} ${venueName(x.venueId)}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  function submit(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try { raiseComplaint({ category: f.get("category"), venueId: f.get("venueId") || null, departmentId: user.departmentId, description: f.get("description"), priority: f.get("priority"), photoDataUrl: photo }, user); toast("Complaint submitted to campus support."); setOpen(false); setPhoto(null); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  function change(item, changes) {
    try { const saved = updateComplaint(item.id, changes, user); setSelected(saved); toast("Complaint updated."); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  const statusCounts = ["open", "assigned", "in_progress", "resolved"].map((x) => ({ name: x.replace("_", " "), value: all.filter((c) => c.status === x).length }));
  const categoryCounts = [...new Set(all.map((x) => x.category))].map((x) => ({ name: x, value: all.filter((c) => c.category === x).length }));
  const priorityCounts = ["low", "medium", "high", "critical"].map((x) => ({ name: x, count: all.filter((c) => c.priority === x).length }));
  const resolved = all.filter((x) => x.resolvedAt);
  const avgHours = resolved.length ? Math.round(resolved.reduce((sum, x) => sum + (new Date(x.resolvedAt) - new Date(x.createdAt)) / 3600000, 0) / resolved.length) : 0;
  return <><PageHeading eyebrow="FACILITIES & SUPPORT" title={maintenanceRole ? "My assigned tasks" : user.role === "Student" ? "My complaints" : "Campus complaints"} description={maintenanceRole ? "Your work queue, assignments and resolution history." : user.role === "Student" ? "Track the issues you have reported." : "Report an issue, track its progress and help keep campus running."} actions={<><Button variant="secondary" onClick={() => csvDownload("complaints.csv", [["Category", "Priority", "Status", "Venue", "Department", "Raised by", "Created", "Resolved"], ...rows.map((x) => [x.category, x.priority, x.status, venueName(x.venueId), getDepartmentName(x.departmentId), personName(x.raisedBy), x.createdAt, x.resolvedAt])])}><Download size={15} /> Export CSV</Button>{canRaise && <Button onClick={() => { setPhoto(null); setOpen(true); }}><Plus size={15} /> Raise complaint</Button>}</>} />
    <div className="stat-grid"><StatCard label="Open" value={all.filter((x) => x.status !== "resolved").length} tone="orange" icon={FileText} /><StatCard label="Critical / high" value={all.filter((x) => ["critical", "high"].includes(x.priority) && x.status !== "resolved").length} tone="orange" icon={Wrench} /><StatCard label="Resolved" value={resolved.length} tone="teal" icon={Check} /><StatCard label="Avg. resolution" value={avgHours} note="Hours" tone="blue" icon={Clock3} /></div>
    {!maintenanceRole && user.role !== "Student" && <div className="grid-2 report-grid"><Card className="section-card"><div className="section-title"><div><h2>Status overview</h2><p>All reported facilities issues</p></div></div><div style={{ height: 200 }}><ResponsiveContainer><PieChart><Pie data={statusCounts} dataKey="value" nameKey="name" innerRadius={52} outerRadius={78} paddingAngle={4}>{statusCounts.map((x, i) => <Cell key={x.name} fill={chartColors[i]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div></Card><Card className="section-card"><div className="section-title"><div><h2>By category</h2><p>Requests by type of issue</p></div></div><div style={{ height: 200 }}><ResponsiveContainer><BarChart data={categoryCounts}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" /><XAxis dataKey="name" tick={{ fontSize: 8, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="value" fill="#00a990" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      <Card className="section-card"><div className="section-title"><div><h2>By priority</h2><p>Service urgency across open and resolved requests</p></div></div><div style={{ height: 200 }}><ResponsiveContainer><BarChart data={priorityCounts}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" /><XAxis dataKey="name" tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="count" fill="#ff8a5b" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      <Card className="section-card"><div className="section-title"><div><h2>By department</h2><p>Requests submitted by academic unit</p></div></div><div style={{ height: 200 }}><ResponsiveContainer><BarChart data={getAll("departments").map((d) => ({ name: d.name, count: all.filter((x) => x.departmentId === d.id).length }))}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" /><XAxis dataKey="name" tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} tick={{ fontSize: 9, fill: "var(--muted)" }} axisLine={false} tickLine={false} /><Tooltip /><Bar dataKey="count" fill="#6c5ce7" radius={[5, 5, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
    </div>}
    <Card className="section-card complaints-table"><div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search complaints..." /><Select label="Status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="all">All statuses</option>{["open", "assigned", "in_progress", "resolved"].map((x) => <option key={x} value={x}>{x.replace("_", " ")}</option>)}</Select><Select label="Priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}><option value="all">All priorities</option>{["low", "medium", "high", "critical"].map((x) => <option key={x}>{x}</option>)}</Select></div>
      <DataTable rows={rows} columns={[
        { key: "category", label: "Complaint", render: (x) => <div><strong>{x.category}</strong>{["high", "critical"].includes(x.priority) && x.status !== "resolved" && Date.now() - new Date(x.createdAt) > 86400000 && <Badge status="overdue" className="overdue-tag">Overdue</Badge>}<small className="muted" style={{ display: "block" }}>{x.description}</small></div> },
        { key: "venueId", label: "Location", render: (x) => venueName(x.venueId) },
        { key: "priority", label: "Priority", render: (x) => <Badge status={x.priority}>{x.priority}</Badge> },
        { key: "status", label: "Status", render: (x) => <Badge status={x.status}>{x.status.replace("_", " ")}</Badge> },
        { key: "createdAt", label: "Reported", render: (x) => showDate(x.createdAt.slice(0, 10)) },
        { key: "actions", label: "", render: (x) => <button className="text-button" onClick={() => { setSelected(x); setAssignId(x.assignedTo || ""); setAssignDepartment(x.departmentId || ""); }}>Details</button> }
      ]} empty="No complaints match your filters." /></Card>
    {selected && <Modal title="Complaint details" onClose={() => setSelected(null)} wide><div className="complaint-detail-head"><div><Badge status={selected.priority}>{selected.priority}</Badge><Badge status={selected.status}>{selected.status.replace("_", " ")}</Badge><h3>{selected.category}</h3><p>{selected.description}</p></div>{selected.photoDataUrl && <img className="complaint-photo" src={selected.photoDataUrl} alt="Uploaded issue" />}</div>{selected.completionPhoto && <div className="field"><span>Maintenance completion evidence</span><img className="complaint-photo" src={selected.completionPhoto} alt="Evidence of completed maintenance work" /></div>}<div className="detail-meta"><span><small>Location</small><strong>{venueName(selected.venueId)}</strong></span><span><small>Department</small><strong>{getDepartmentName(selected.departmentId)}</strong></span><span><small>Reported by</small><strong>{personName(selected.raisedBy)}</strong></span><span><small>Reported</small><strong>{new Date(selected.createdAt).toLocaleString()}</strong></span></div>
      <div className="section-title"><h3>Progress timeline</h3></div><Timeline items={selected.timeline || []} />
      {canManageComplaint && selected.status !== "resolved" && <div className="task-controls"><Select label="Assign department" value={assignDepartment} onChange={(e) => setAssignDepartment(e.target.value)}>{getAll("departments").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select><Select label="Assign maintenance staff" value={assignId} onChange={(e) => setAssignId(e.target.value)}><option value="">Unassigned</option>{maintenance.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select><Select label="Priority" value={selected.priority} onChange={(e) => change(selected, { priority: e.target.value })}>{["low", "medium", "high", "critical"].map((x) => <option key={x}>{x}</option>)}</Select><Button onClick={() => change(selected, { assignedTo: assignId || null, departmentId: assignDepartment, status: assignId ? "assigned" : selected.status })}>Save assignment</Button></div>}
      {maintenanceRole && selected.status !== "resolved" && <div className="task-controls"><TextArea label="Resolution note" placeholder="What changed? Add details for the requester." id="resolution-note" /><label className="field"><span>Completion evidence photo</span><input type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; if (file.size > 2 * 1024 * 1024) { toast("Evidence photo must be smaller than 2 MB.", "error"); event.target.value = ""; return; } const reader = new FileReader(); reader.onload = () => setCompletionEvidence(reader.result); reader.readAsDataURL(file); }} /></label>{completionEvidence && <img className="photo-preview" src={completionEvidence} alt="Selected completion evidence" />}<Button variant="ghost" onClick={() => change(selected, { status: "in_progress", note: "Work started by maintenance." })}>Mark in progress</Button><Button onClick={() => { const note = document.getElementById("resolution-note").value; if (!note.trim()) { toast("Add a short resolution note.", "error"); return; } if (!completionEvidence) { toast("Upload a completion evidence photo.", "error"); return; } change(selected, { status: "resolved", resolutionNote: note, completionPhoto: completionEvidence }); setSelected(null); }}>Resolve task</Button></div>}
      {isAdmin(user.role) && selected.status !== "resolved" && <Button className="top-gap" onClick={() => change(selected, { status: selected.status === "open" ? "assigned" : "in_progress", assignedTo: selected.assignedTo || maintenance[0]?.id })}>Advance status</Button>}
    </Modal>}
    {open && <Modal title="Raise a campus complaint" onClose={() => setOpen(false)}><form onSubmit={submit}><div className="form-grid"><Select label="Category" name="category" required><option value="">Select category</option>{["Electrical", "Plumbing", "IT/Network", "Furniture", "Cleaning", "Other"].map((x) => <option key={x}>{x}</option>)}</Select><Select label="Priority" name="priority" defaultValue="medium"><option>low</option><option>medium</option><option>high</option><option>critical</option></Select><Select label="Venue (optional)" name="venueId"><option value="">Campus-wide / no specific venue</option>{getAll("venues").map((x) => <option key={x.id} value={x.id}>{x.name} · {x.roomNo}</option>)}</Select><TextArea className="span-2" label="Describe the issue" name="description" placeholder="Tell us what happened and where..." required /><div className="span-2 field"><span>Photo (optional)</span><input type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; if (file.size > 2 * 1024 * 1024) { toast("Photo must be smaller than 2 MB.", "error"); e.target.value = ""; return; } const reader = new FileReader(); reader.onload = () => setPhoto(reader.result); reader.readAsDataURL(file); }} />{photo && <img className="photo-preview" src={photo} alt="Complaint preview" />}</div></div><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Submit complaint</Button></div></form></Modal>}
  </>;
}

function RotatingPassQr({ pass }) {
  const [tick, setTick] = React.useState(Date.now());
  React.useEffect(() => { const id = setInterval(() => setTick(Date.now()), 1000); return () => clearInterval(id); }, []);
  const seconds = 30 - Math.floor((tick % 30000) / 1000);
  const token = React.useMemo(() => rotatingPassToken(pass), [pass.id, Math.floor(tick / 30000)]);
  return <div className="qr-box">
    <QRCodeSVG value={token} size={132} level="M" />
    <span className="qr-timer"><ProgressRing progress={seconds / 30}>{seconds}</ProgressRing><small>Refreshes every 30 seconds</small></span>
    <details><summary>Show rotating token</summary><code>{token}</code></details>
  </div>;
}

export function GatePassScreen({ user, toast, refresh }) {
  const [searchParams] = useSearchParams();
  const [open, setOpen] = React.useState(false), [approval, setApproval] = React.useState(null), [remarks, setRemarks] = React.useState("");
  const [gateLocation, setGateLocation] = React.useState(null);
  const settings = getAll("settings")[0] || { campusLat: 12.9716, campusLng: 77.5946, geofenceRadiusM: 650 };
  const [prefillEvent, setPrefillEvent] = React.useState(searchParams.get("event") || "");
  const passes = getAll("gatePasses").filter((x) => {
    if (["Student", "Faculty/Staff"].includes(user.role)) return x.studentId === user.id;
    if (user.role === "HOD") return users().find((person) => person.id === x.studentId)?.departmentId === user.departmentId;
    if (user.role === "Security Personnel") return ["approved", "out", "completed"].includes(x.status);
    return true;
  }).sort((a, b) => b.id.localeCompare(a.id));
  const onDutyEvents = getAll("events").filter((x) => x.status === "approved" && x.date >= today() &&
    (user.role !== "Student" || getAll("registrations").some((registration) => registration.eventId === x.id && registration.studentId === user.id)));
  const canApprove = canApprovePass(user.role);
  const geofenceDistance = gateLocation
    ? haversine(settings.campusLat, settings.campusLng, gateLocation.lat, gateLocation.lng)
    : null;
  const isInsideCampus = geofenceDistance !== null && geofenceDistance <= settings.geofenceRadiusM;
  function readStudentLocation() {
    if (!navigator.geolocation) { toast("Location is not supported by this browser.", "error"); return; }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setGateLocation({ lat: coords.latitude, lng: coords.longitude, simulated: false }),
      (error) => toast(error.message || "Location permission was denied.", "error"),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }
  function simulateStudentLocation(inside) {
    const latitudeOffset = settings.geofenceRadiusM * (inside ? 0.35 : 1.35) / 111320;
    setGateLocation({
      lat: settings.campusLat + latitudeOffset,
      lng: settings.campusLng,
      simulated: true
    });
  }
  React.useEffect(() => {
    const eventId = searchParams.get("event");
    if (eventId && user.role === "Student") { setPrefillEvent(eventId); setOpen(true); }
  }, [searchParams, user.role]);
  function submit(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try { requestPass({ reason: f.get("reason"), outTime: f.get("outTime"), expectedReturn: f.get("expectedReturn"), isOnDuty: f.get("isOnDuty") === "on", eventId: f.get("eventId") || null }, user); toast("Pass request sent to your department approver."); setOpen(false); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  function decide(decision) {
    try { decidePass(approval.id, decision, remarks, user); toast(`Gate pass ${decision === "approve" ? "approved" : "rejected"}.`); setApproval(null); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  const pending = passes.filter((x) => x.status === "pending" && (user.role === "Super Admin" || user.role === "HOD" && users().find((u) => u.id === x.studentId)?.departmentId === user.departmentId));
  const canRequest = ["Student", "Faculty/Staff"].includes(user.role);
  return <><PageHeading eyebrow="CAMPUS MOVEMENT" title={canRequest ? "My gate passes" : user.role === "Security Personnel" ? "Approved passes & movement" : "Gate pass management"} description={canRequest ? "Request permission and track your own pass status." : user.role === "Security Personnel" ? "Verify approved passes and record campus movements." : "Monitor campus pass applications and review eligible requests."} actions={canRequest && <Button onClick={() => { setPrefillEvent(searchParams.get("event") || ""); setOpen(true); }}><Plus size={15} /> Request a pass</Button>} />
    {user.role === "Student" && <Card className="section-card"><div className="section-title"><div><h2>Campus location check</h2><p>Compare your device location with the configured campus geofence ({settings.geofenceRadiusM} m).</p></div><Button variant="secondary" onClick={readStudentLocation}><MapPin size={14} /> Use my location</Button></div>
      <div className="toolbar"><Button variant="ghost" onClick={() => simulateStudentLocation(true)}>Simulate inside</Button><Button variant="ghost" onClick={() => simulateStudentLocation(false)}>Simulate outside</Button></div>
      {gateLocation ? <div><Badge status={isInsideCampus ? "approved" : "rejected"}>{isInsideCampus ? "Inside campus" : "Outside campus"} · {Math.round(geofenceDistance)} m away{gateLocation.simulated ? " · simulated" : ""}</Badge><div className="muted small top-gap">{gateLocation.simulated ? "Demo location only. This does not change or validate pass approvals." : "Location is checked on this device and is not authoritative gate verification."}</div><div className="map-wrap"><MapContainer center={[settings.campusLat, settings.campusLng]} zoom={14} scrollWheelZoom={false}><TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><Circle center={[settings.campusLat, settings.campusLng]} radius={settings.geofenceRadiusM} pathOptions={{ color: "#6c5ce7", fillColor: "#6c5ce7", fillOpacity: .1 }} /><Marker position={[settings.campusLat, settings.campusLng]} icon={mapIcon} /><Marker position={[gateLocation.lat, gateLocation.lng]} icon={mapIcon} /></MapContainer></div></div> : <p className="muted small">Allow browser location access or use a demo simulation to check inside/outside status.</p>}
    </Card>}
    {canApprove && <div className="stat-grid"><StatCard label="Awaiting review" value={pending.length} icon={ClipboardCheck} tone="orange" /><StatCard label="Currently outside" value={passes.filter((x) => x.status === "out").length} icon={Shield} tone="blue" /><StatCard label="Approved today" value={passes.filter((x) => x.status === "approved").length} icon={Check} tone="teal" /></div>}
    {canApprove && <Card className="section-card"><div className="section-title"><div><h2>Requests awaiting review</h2><p>Confirm student details and recent gate-pass history before deciding.</p></div></div><DataTable rows={pending} columns={[
      { key: "studentId", label: "Student", render: (x) => { const s = users().find((u) => u.id === x.studentId); return <div><strong>{s?.name}</strong><small className="muted" style={{ display: "block" }}>{s?.registerNo} · {getDepartmentName(s?.departmentId)}</small></div>; } },
      { key: "reason", label: "Reason", render: (x) => <div>{x.reason}{x.isOnDuty && <Badge>On duty</Badge>}<small className="muted" style={{ display: "block" }}>Out {x.outTime} · Return by {x.expectedReturn}</small></div> },
      { key: "history", label: "Pass history", render: (x) => getAll("gatePasses").filter((p) => p.studentId === x.studentId).length - 1 },
      { key: "actions", label: "", render: (x) => <Button className="button-small" variant="ghost" onClick={() => { setApproval(x); setRemarks(""); }}>Review request</Button> }
    ]} empty="No pass requests need review." /></Card>}
    <div className="section-title passes-heading"><div><h2>{user.role === "Student" ? "Your passes" : "Pass activity"}</h2><p>QR tickets are generated when a request is approved.</p></div></div>
    <div className="pass-list">{passes.map((pass) => {
      const student = users().find((x) => x.id === pass.studentId);
      return <Card className="pass-ticket" key={pass.id}><div className="pass-ticket-main"><div className="pass-topline"><span className="eyebrow">CAMPUS EXIT PASS</span><Badge status={pass.status}>{pass.status}</Badge></div><h3>{pass.reason}</h3><div className="pass-meta"><span><small>Student</small><strong>{student?.name}</strong><em>{student?.registerNo} · {getDepartmentName(student?.departmentId)}</em></span><span><small>Departure</small><strong>{pass.outTime}</strong><em>Return by {pass.expectedReturn}</em></span><span><small>Pass type</small><strong>{pass.isOnDuty ? "On duty" : "Personal"}</strong><em>{pass.eventId ? getById("events", pass.eventId)?.title : "Personal pass"}</em></span></div><div className="pass-status-line"><Badge status={pass.status}>{pass.status}</Badge>{pass.actualExit && <span>Exited {new Date(pass.actualExit).toLocaleString()}</span>}{pass.actualReturn && <span>Returned {new Date(pass.actualReturn).toLocaleString()}</span>}{pass.remarks && <span>{pass.remarks}</span>}</div></div>
        {user.role === "Student" && pass.studentId === user.id && pass.status === "approved" && <RotatingPassQr pass={pass} />}
      </Card>;
    })}{!passes.length && <Card className="section-card"><div className="empty-state">You have no passes yet. Request one when you need to leave campus.</div></Card>}</div>
    {approval && <Modal title="Review gate pass request" onClose={() => setApproval(null)}><div className="review-summary"><strong>{personName(approval.studentId)}</strong><p>{users().find((x) => x.id === approval.studentId)?.registerNo} · {getDepartmentName(users().find((x) => x.id === approval.studentId)?.departmentId)}</p><small>{approval.reason} · Out {approval.outTime}, expected back {approval.expectedReturn}</small><p>Previous passes: {getAll("gatePasses").filter((x) => x.studentId === approval.studentId && x.id !== approval.id).map((x) => `${x.reason} (${x.status})`).join(" · ") || "No previous passes"}</p></div><TextArea label="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional note for the student" /><div className="form-actions"><Button variant="danger" onClick={() => decide("reject")}><X size={14} /> Reject</Button><Button onClick={() => decide("approve")}><Check size={14} /> Approve</Button></div></Modal>}
    {open && <Modal title="Request a gate pass" onClose={() => setOpen(false)}><p className="muted small">Your department HOD will be notified for review.</p><form onSubmit={submit}><div className="form-grid"><TextArea className="span-2" label="Reason for leaving" name="reason" placeholder="Where are you going and why?" required /><Input label="Departure time" name="outTime" type="time" required /><Input label="Expected return" name="expectedReturn" type="time" required />
      <label className="check-row span-2"><input type="checkbox" name="isOnDuty" defaultChecked={Boolean(prefillEvent)} /> This is an On-Duty pass for a campus event</label>
      <Select className="span-2" label="Linked event (optional)" name="eventId" defaultValue={prefillEvent}><option value="">No linked event</option>{onDutyEvents.map((e) => <option value={e.id} key={e.id}>{e.title} · {showDate(e.date)}</option>)}</Select></div><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit">Send for approval</Button></div></form></Modal>}
  </>;
}

function MapPickerEvents({ onPick }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}
function InlineQrScanner({ onScan }) {
  const id = React.useId().replaceAll(":", "");
  const [active, setActive] = React.useState(false), [error, setError] = React.useState("");
  const scanner = React.useRef(null), onScanRef = React.useRef(onScan);
  onScanRef.current = onScan;
  React.useEffect(() => {
    if (!active) return undefined;
    let mounted = true;
    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (!mounted) return;
      const instance = new Html5Qrcode(id); scanner.current = instance;
      instance.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 220, height: 220 } }, (value) => {
        setActive(false); instance.stop().catch(() => {}); onScanRef.current(value);
      }, () => {}).catch((err) => { setError(err?.message || "Camera could not start."); setActive(false); });
    }).catch(() => { setError("QR camera module could not load."); setActive(false); });
    return () => { mounted = false; if (scanner.current?.isScanning) scanner.current.stop().catch(() => {}); };
  }, [active, id]);
  return <div className="inline-scanner"><Button variant="secondary" onClick={() => { setError(""); setActive((x) => !x); }}><Camera size={14} />{active ? "Stop camera" : "Scan with camera"}</Button><div id={id} className={`inline-camera ${active ? "camera-active" : ""}`}>{!active && <span>Camera preview</span>}</div>{error && <div className="error-box">{error}</div>}</div>;
}
const mapIcon = L.divIcon({ className: "campus-map-pin", html: "<span></span>", iconSize: [18, 18], iconAnchor: [9, 9] });
export function SecurityScreen({ user, toast, refresh }) {
  const [token, setToken] = React.useState(""), [result, setResult] = React.useState(null), [scanState, setScanState] = React.useState("idle");
  const [scannerError, setScannerError] = React.useState(""), [location, setLocation] = React.useState(null);
  const [cameraOn, setCameraOn] = React.useState(false), scanner = React.useRef(null);
  const [historySearch, setHistorySearch] = React.useState(""), [historyFrom, setHistoryFrom] = React.useState(""), [historyTo, setHistoryTo] = React.useState("");
  const settings = getAll("settings")[0] || { campusLat: 12.9716, campusLng: 77.5946, geofenceRadiusM: 650 };
  const dist = location ? haversine(settings.campusLat, settings.campusLng, location.lat, location.lng) : 0;
  const inside = location ? dist <= settings.geofenceRadiusM : null;
  const outside = getAll("gatePasses").filter((x) => x.status === "out");
  const movements = getAll("gatePasses").filter((x) => ["out", "completed"].includes(x.status) && (x.actualExit || x.actualReturn) &&
    [x.actualExit, x.actualReturn].filter(Boolean).some((time) => (!historyFrom || time.slice(0, 10) >= historyFrom) && (!historyTo || time.slice(0, 10) <= historyTo)) &&
    `${personName(x.studentId)} ${x.reason} ${users().find((u) => u.id === x.studentId)?.registerNo || ""}`.toLowerCase().includes(historySearch.toLowerCase()))
    .sort((a, b) => (b.actualExit || b.actualReturn).localeCompare(a.actualExit || a.actualReturn));
  React.useEffect(() => {
    if (!cameraOn) return undefined;
    let active = true;
    import("html5-qrcode").then(({ Html5Qrcode }) => {
      if (!active) return;
      const instance = new Html5Qrcode("gate-camera");
      scanner.current = instance;
      instance.start({ facingMode: "environment" }, { fps: 10, qrbox: { width: 240, height: 240 } }, (text) => {
        setToken(text); setCameraOn(false); instance.stop().catch(() => {}); handleScan(text);
      }, () => {}).catch((err) => { setScannerError(err?.message || "Camera could not start. Use the token field instead."); setCameraOn(false); });
    }).catch(() => { setScannerError("QR camera module could not load."); setCameraOn(false); });
    return () => { active = false; if (scanner.current?.isScanning) scanner.current.stop().catch(() => {}); };
  // handleScan is intentionally accessed through the current render; scanner is recreated only on explicit start.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraOn]);
  function applyLocation(coords) {
    setLocation(coords);
    const isInside = haversine(settings.campusLat, settings.campusLng, coords.lat, coords.lng) <= settings.geofenceRadiusM;
    const observedStudent = result?.student;
    const activePass = observedStudent && getAll("gatePasses").some((x) => x.studentId === observedStudent.id && ["approved", "out"].includes(x.status));
    if (!isInside && observedStudent && !activePass) {
      [...users().filter((x) => x.role === "Security Personnel" || x.role === "HOD" && x.departmentId === observedStudent.departmentId)].forEach((x) => notify(x.id, `${observedStudent.name} is outside the campus geofence without an active pass.`, "/security"));
      audit(user.id, "Geofence alert", `${observedStudent.name} outside campus without active pass`);
      toast("Security and the student's HOD have been notified.", "error");
    }
  }
  function getLocation() {
    if (!navigator.geolocation) { toast("Location is not supported by this browser.", "error"); return; }
    navigator.geolocation.getCurrentPosition((p) => applyLocation({ lat: p.coords.latitude, lng: p.coords.longitude }), (e) => toast(e.message || "Location permission was denied.", "error"), { enableHighAccuracy: true, timeout: 10000 });
  }
  async function handleScan(raw = token) {
    if (!raw.trim()) { toast("Paste a pass token or scan a QR code.", "error"); return; }
    const scanned = await scanPass(raw.trim(), location, user);
    setResult(scanned); setScanState(scanned.valid ? "valid" : "invalid");
    if (scanned.valid) { toast(scanned.action === "exit" ? "Exit recorded." : "Return recorded."); refresh(); }
    else toast(scanned.reason, "error");
  }
  return <><PageHeading eyebrow="GATE OPERATIONS" title="Security desk" description="Verify a live QR pass or use its token to log a student's campus movement." />
    <div className="security-grid"><div className="stack"><Card className="section-card"><div className="section-title"><div><h2>Scan a pass</h2><p>Rotating QR tokens expire after 60 seconds.</p></div><Button variant="secondary" onClick={() => { setCameraOn(!cameraOn); setScannerError(""); }}><Camera size={15} /> {cameraOn ? "Stop camera" : "Use camera"}</Button></div>
      <div id="gate-camera" className={`camera-preview ${cameraOn ? "camera-active" : ""}`}>{!cameraOn && <div><ScanLine size={30} /><span>Camera preview appears here when enabled</span></div>}</div>{scannerError && <div className="error-box">{scannerError}</div>}
      <div className="scan-token"><Input label="Paste pass QR token" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste the live token from the student's ticket" /><Button onClick={() => handleScan()}>Verify pass</Button></div>
      {result && <div className={`scan-result ${result.valid ? "valid" : "invalid"}`}><div className="scan-result-icon">{result.valid ? <CheckCircle2 size={26} /> : <X size={26} />}</div><div><strong>{result.valid ? `VALID · ${result.action === "exit" ? "EXIT RECORDED" : "RETURN RECORDED"}` : "INVALID / EXPIRED"}</strong><p>{result.valid ? `${result.student?.name} · ${result.student?.registerNo} · ${getDepartmentName(result.student?.departmentId)}` : result.reason}</p></div></div>}
    </Card>
    <Card className="section-card"><div className="section-title"><div><h2>Location & geofence</h2><p>Campus radius: {settings.geofenceRadiusM} m</p></div><Button variant="secondary" onClick={getLocation}><MapPin size={14} /> Use my location</Button></div>
      <p className="muted small">Location is read from this device only after you grant browser permission. A location alert is evaluated against the most recently scanned pass holder.</p>
      {inside !== null && <Badge status={inside ? "approved" : "rejected"}>{inside ? "Inside campus" : "Outside campus"} · {Math.round(dist)} m away</Badge>}
      <div className="map-wrap"><MapContainer center={[settings.campusLat, settings.campusLng]} zoom={14} scrollWheelZoom={false}><TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><Circle center={[settings.campusLat, settings.campusLng]} radius={settings.geofenceRadiusM} pathOptions={{ color: "#6c5ce7", fillColor: "#6c5ce7", fillOpacity: .1 }} /><Marker position={[settings.campusLat, settings.campusLng]} icon={mapIcon} />{location && <Marker position={[location.lat, location.lng]} icon={mapIcon} />}</MapContainer></div>
    </Card></div>
    <Card className="section-card outside-board"><div className="section-title"><div><h2>Currently outside campus</h2><p>Live board for students with an active exit record.</p></div><Badge status={outside.length ? "in_progress" : "resolved"}>{outside.length} outside</Badge></div>
      <DataTable rows={outside.map((x) => ({ ...x, elapsed: x.actualExit ? Math.floor((Date.now() - new Date(x.actualExit)) / 60000) : 0 }))} columns={[
        { key: "studentId", label: "Student", render: (x) => <div><strong>{personName(x.studentId)}</strong><small className="muted" style={{ display: "block" }}>{users().find((u) => u.id === x.studentId)?.registerNo} · {getDepartmentName(users().find((u) => u.id === x.studentId)?.departmentId)}</small></div> },
        { key: "reason", label: "Reason" }, { key: "actualExit", label: "Exited", render: (x) => x.actualExit ? new Date(x.actualExit).toLocaleTimeString() : "—" },
        { key: "expectedReturn", label: "Expected return" }, { key: "elapsed", label: "Elapsed", render: (x) => `${Math.floor(x.elapsed / 60)}h ${x.elapsed % 60}m` },
        { key: "overdue", label: "Status", render: (x) => <Badge status={new Date().toTimeString().slice(0, 5) > x.expectedReturn ? "overdue" : "out"}>{new Date().toTimeString().slice(0, 5) > x.expectedReturn ? "Overdue" : "Outside"}</Badge> }
      ]} empty="No students are currently outside." /></Card>
    <Card className="section-card movement-history"><div className="section-title"><div><h2>Movement history</h2><p>Recorded gate entries and returns with optional geolocation.</p></div><Button variant="secondary" onClick={() => csvDownload("gate-movements.csv", [["Student", "Register no.", "Reason", "Exit time", "Return time", "Exit coordinates", "Return coordinates"], ...movements.map((x) => [personName(x.studentId), users().find((u) => u.id === x.studentId)?.registerNo, x.reason, x.actualExit, x.actualReturn, x.exitLat == null ? "" : `${x.exitLat},${x.exitLng}`, x.returnLat == null ? "" : `${x.returnLat},${x.returnLng}`])])}><Download size={14} /> Export CSV</Button></div>
      <div className="toolbar"><SearchBox value={historySearch} onChange={setHistorySearch} placeholder="Search student or reason..." /><Input label="From" type="date" value={historyFrom} onChange={(e) => setHistoryFrom(e.target.value)} /><Input label="To" type="date" value={historyTo} onChange={(e) => setHistoryTo(e.target.value)} /></div>
      <DataTable rows={movements} columns={[
        { key: "studentId", label: "Student", render: (x) => <div><strong>{personName(x.studentId)}</strong><small className="muted" style={{ display: "block" }}>{users().find((u) => u.id === x.studentId)?.registerNo}</small></div> },
        { key: "reason", label: "Reason" }, { key: "actualExit", label: "Exit", render: (x) => x.actualExit ? new Date(x.actualExit).toLocaleString() : "—" },
        { key: "actualReturn", label: "Return", render: (x) => x.actualReturn ? new Date(x.actualReturn).toLocaleString() : "Still outside" },
        { key: "coordinates", label: "Location points", render: (x) => x.exitLat == null ? "Not captured" : `${x.exitLat.toFixed(4)}, ${x.exitLng.toFixed(4)}` }
      ]} empty="No movement records match your filters." /></Card>
    </div>
  </>;
}

export function EventsScreen({ user, toast, refresh }) {
  const [tab, setTab] = React.useState(user.role === "Student" ? "Discover" : ["Faculty/Staff", "Event Coordinator"].includes(user.role) ? "My events" : "Events");
  const [createOpen, setCreateOpen] = React.useState(false), [registerEvent, setRegisterEvent] = React.useState(null), [teamMembers, setTeamMembers] = React.useState("");
  const [approval, setApproval] = React.useState(null), [remarks, setRemarks] = React.useState("");
  const [participantsEvent, setParticipantsEvent] = React.useState(null), [participantsSearch, setParticipantsSearch] = React.useState(""), [scanToken, setScanToken] = React.useState("");
  const [certificate, setCertificate] = React.useState(null), [feedbackReg, setFeedbackReg] = React.useState(null), [registrationQr, setRegistrationQr] = React.useState(null), [celebrate, setCelebrate] = React.useState(false);
  const isStudent = user.role === "Student";
  React.useEffect(() => {
    getAll("events").filter((event) => event.status === "approved" && event.date === today()).forEach((event) => {
      getAll("registrations").filter((registration) => registration.eventId === event.id).forEach((registration) => {
        const marker = `event-day-${event.id}-${registration.studentId}`;
        if (!getAll("auditLogs").some((log) => log.details === marker)) {
          notify(registration.studentId, `Today is ${event.title}! Your event starts at ${event.startTime}.`, "/events");
          audit(user.id, "Sent event-day reminder", marker);
        }
      });
    });
  }, [user.id]);
  const registeredIds = getAll("registrations").filter((x) => x.studentId === user.id).map((x) => x.eventId);
  const eventList = getAll("events").filter((x) => {
    if (tab === "Pending approvals") return (user.role === "HOD" && x.status === "pending_hod" && x.departmentId === user.departmentId) ||
      (user.role === "Campus Administrator" && (x.status === "pending_admin" || getAll("escalations").some((e) => e.recordId === x.id && e.recordType === "Event proposal" && e.status === "open"))) ||
      (user.role === "Super Admin" && x.status.startsWith("pending"));
    if (isStudent) return (x.status === "approved" || registeredIds.includes(x.id));
    if (user.role === "HOD") return x.departmentId === user.departmentId;
    if (tab === "My events") return x.coordinatorId === user.id;
    if (tab === "Schedule") return x.status === "approved" && x.date >= today() &&
      (!["Faculty/Staff", "Event Coordinator"].includes(user.role) || x.coordinatorId === user.id);
    if (["Faculty/Staff", "Event Coordinator"].includes(user.role)) return x.coordinatorId === user.id;
    return true;
  }).sort((a, b) => a.date.localeCompare(b.date));
  function submitEvent(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try { createEvent({ title: f.get("title"), description: f.get("description"), date: f.get("date"), startTime: f.get("startTime"), endTime: f.get("endTime"), venueId: f.get("venueId"), maxParticipants: f.get("maxParticipants"), allowTeams: f.get("allowTeams") === "on", teamSize: f.get("teamSize") }, user); toast("Event submitted to your HOD."); setCreateOpen(false); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  function decide(decision) {
    try { decideEvent(approval.id, decision, remarks, user); toast(`Event ${decision === "approve" ? "approved" : "rejected"}.`); setApproval(null); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  function register(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try {
      const members = teamMembers.split(",").map((x) => x.trim()).filter(Boolean).map((registerNo) => users().find((u) => u.registerNo.toLowerCase() === registerNo.toLowerCase()));
      if (members.some((x) => !x)) throw new Error("One or more register numbers were not found.");
      const team = f.get("teamName") || "";
      if (registerEvent.allowTeams && team && members.length + 1 < registerEvent.teamSize) throw new Error(`This event needs ${registerEvent.teamSize} members per team, including you.`);
      registerForEvent(registerEvent.id, { teamName: team, teamMembers: members.map((x) => x.id) }, user);
      toast("You're registered!"); setRegisterEvent(null); setTeamMembers(""); refresh();
    } catch (err) { toast(err.message, "error"); }
  }
  function scanAttendance(value = scanToken) {
    try { markAttendance(value.trim(), user); toast("Attendance recorded. Confetti time! 🎉"); setScanToken(""); setCelebrate(true); window.setTimeout(() => setCelebrate(false), 1700); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  function completeEvent(item) {
    try { finishEvent(item, user); toast("Event marked completed."); refresh(); }
    catch (err) { toast(err.message, "error"); }
  }
  function saveRating(e) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    try {
      saveFeedback(feedbackReg.id, f.get("rating"), f.get("feedback"), user);
      audit(user.id, "Submitted event feedback", feedbackReg.id);
      toast("Thanks for sharing your feedback."); setFeedbackReg(null); refresh();
    } catch (err) { toast(err.message, "error"); }
  }
  const canCreate = [...["Super Admin", "Campus Administrator", "Event Coordinator", "Faculty/Staff"]].includes(user.role);
  const canTakeAttendance = ["Super Admin", "Event Coordinator", "Faculty/Staff"].includes(user.role);
  const canViewParticipants = ["Super Admin", "Campus Administrator", "HOD"].includes(user.role) || ["Event Coordinator", "Faculty/Staff"].includes(user.role);
  const canApproveEvent = (e) => (user.role === "HOD" && e.status === "pending_hod" && e.departmentId === user.departmentId) || (user.role === "Campus Administrator" && (e.status === "pending_admin" || getAll("escalations").some((item) => item.recordId === e.id && item.recordType === "Event proposal" && item.status === "open"))) || (user.role === "Super Admin" && e.status.startsWith("pending"));
  const myRegistration = (eventId) => getAll("registrations").find((x) => x.eventId === eventId && x.studentId === user.id);
  return <>  <PageHeading eyebrow="CAMPUS LIFE" title={isStudent ? "Discover what's happening" : "Events & experiences"} description={isStudent ? "Find your next campus moment, meet your people and make it count." : "Bring the campus together, from event proposal to attendance and certificates."} actions={<>{canCreate && <Button onClick={() => setCreateOpen(true)}><Plus size={15} /> Create event</Button>}{!isStudent && <Button variant="secondary" onClick={() => csvDownload("events.csv", [["Title", "Date", "Time", "Venue", "Status", "Participants"], ...eventList.map((x) => [x.title, x.date, `${x.startTime}-${x.endTime}`, venueName(x.venueId), x.status, getAll("registrations").filter((r) => r.eventId === x.id).length])])}><Download size={15} /> Export</Button>}</>} />
    {celebrate && <div className="confetti-overlay" aria-hidden="true">{Array.from({ length: 34 }, (_, i) => <i key={i} style={{ "--i": i }} />)}</div>}
    <div className="toolbar"><div className="switch-tabs">{[...(isStudent ? ["Discover"] : ["Events"]), ...(canCreate && !isStudent ? ["My events"] : []), ...(isApprover(user.role) ? ["Pending approvals"] : []), "Schedule", ...(canTakeAttendance ? ["Attendance"] : [])].map((x) => <button key={x} className={tab === x ? "active" : ""} onClick={() => setTab(x)}>{x}</button>)}</div></div>
    {tab === "Attendance" && canTakeAttendance && <Card className="section-card"><div className="section-title"><div><h2>Attendance desk</h2><p>Scan or paste a registration QR token to check in a participant.</p></div></div><div className="scan-token"><Input label="Registration token" value={scanToken} onChange={(e) => setScanToken(e.target.value)} placeholder="REG-..." /><Button onClick={() => scanAttendance()}><Check size={14} /> Check in</Button></div><InlineQrScanner onScan={(value) => scanAttendance(value)} /></Card>}
    {tab === "Schedule" && <Card className="section-card schedule-card"><div className="section-title"><div><h2>Upcoming schedule</h2><p>Approved events grouped by date.</p></div></div>{eventList.map((x, i) => <div className="schedule-row" key={x.id}><div className="schedule-date"><strong>{new Date(`${x.date}T00:00:00`).getDate()}</strong><small>{new Date(`${x.date}T00:00:00`).toLocaleDateString(undefined, { month: "short" })}</small></div><div className="schedule-content"><strong>{x.title}</strong><small>{x.startTime}–{x.endTime} · {venueName(x.venueId)} · {getAll("registrations").filter((r) => r.eventId === x.id).length} registered</small></div><Badge status={x.status}>{x.status}</Badge></div>)}{!eventList.length && <div className="empty-state">No upcoming events on the calendar yet.</div>}</Card>}
    {tab !== "Schedule" && tab !== "Attendance" && <div className="event-grid">{eventList.map((item, index) => {
      const regs = getAll("registrations").filter((x) => x.eventId === item.id), reg = myRegistration(item.id);
      const seats = Math.max(0, item.maxParticipants - regs.length);
      return <Card className="event-card" key={item.id}><div className={`event-banner event-banner-${index % 4}`}><h3>{item.title}</h3><div className="date-tile"><strong>{new Date(`${item.date}T00:00:00`).getDate()}</strong>{new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { month: "short" }).toUpperCase()}</div></div>
        <div className="event-body"><div className="event-meta-row"><Badge status={item.status}>{item.status.replace("_", " ")}</Badge><span className="muted tiny">{showDate(item.date)} · {item.startTime}</span></div><p>{item.description}</p><div className="event-venue"><MapPin size={13} /> {venueName(item.venueId)} · {getDepartmentName(item.departmentId)}</div><div className="seat-summary"><span>{seats} seats left</span><span>{regs.length}/{item.maxParticipants}</span></div><div className="progress-track"><span style={{ width: `${Math.min(100, regs.length / item.maxParticipants * 100)}%` }} /></div>
          <div className="event-actions">
            {isStudent && item.status === "approved" && !reg && <Button className="button-small" disabled={seats === 0} onClick={() => setRegisterEvent(item)}><UserPlus size={13} /> Register</Button>}
            {isStudent && reg && <><Badge status={reg.attended ? "completed" : "approved"}>{reg.attended ? "Attended" : "Registered"}</Badge><Button className="button-small" variant="secondary" onClick={() => setRegistrationQr({ event: item, registration: reg })}><ScanLine size={13} /> My QR</Button></>}
            {reg?.attended && item.status === "completed" && <Button className="button-small" variant="secondary" onClick={() => setCertificate({ event: item, registration: reg })}><FileText size={13} /> Certificate</Button>}
            {reg?.attended && item.status === "completed" && !reg.rating && <Button className="button-small" variant="ghost" onClick={() => setFeedbackReg(reg)}><Star size={13} /> Feedback</Button>}
            {reg && item.status === "approved" && <Link className="button button-ghost button-small" to={`/gate-passes?event=${item.id}`}>Request On-Duty pass</Link>}
            {canApproveEvent(item) && <Button className="button-small" variant="ghost" onClick={() => { setApproval(item); setRemarks(""); }}>Review</Button>}
            {canViewParticipants && (["Super Admin", "Campus Administrator"].includes(user.role) || user.role === "HOD" && item.departmentId === user.departmentId || item.coordinatorId === user.id) && <Button className="button-small" variant="secondary" onClick={() => setParticipantsEvent(item)}>Participants · {regs.length}</Button>}
            {canCreate && item.coordinatorId === user.id && item.status === "approved" && item.date <= today() && <Button className="button-small" variant="secondary" onClick={() => completeEvent(item)}>Mark complete</Button>}
          </div>
        </div></Card>;
    })}{!eventList.length && <Card className="section-card"><div className="empty-state">No events match this view right now.</div></Card>}</div>}
    {createOpen && <Modal title="Create a campus event" onClose={() => setCreateOpen(false)} wide><p className="muted small">Events go to your HOD, then Campus Administration. Venue availability is checked before submission and final approval.</p><form onSubmit={submitEvent}><div className="form-grid"><Input label="Event title" name="title" placeholder="A memorable event name" required /><Select label="Venue" name="venueId" required>{getAll("venues").map((x) => <option value={x.id} key={x.id}>{x.name} · {x.capacity} seats</option>)}</Select><Input label="Date" name="date" type="date" min={today()} defaultValue={today()} required /><Input label="Maximum participants" name="maxParticipants" type="number" min="1" defaultValue="80" required /><Input label="Start time" name="startTime" type="time" required /><Input label="End time" name="endTime" type="time" required /><TextArea className="span-2" label="Description" name="description" placeholder="What will participants experience?" required /><label className="check-row"><input type="checkbox" name="allowTeams" /> Allow teams</label><Input label="Team size (including you)" name="teamSize" type="number" min="1" defaultValue="1" /></div><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button><Button type="submit">Submit for approval</Button></div></form></Modal>}
    {approval && <Modal title="Review event" onClose={() => setApproval(null)}><div className="review-summary"><strong>{approval.title}</strong><p>{showDate(approval.date)} · {approval.startTime}–{approval.endTime}</p><small>{venueName(approval.venueId)} · {approval.maxParticipants} max participants · {personName(approval.coordinatorId)}</small><p>{approval.description}</p></div><Stepper steps={["HOD review", "Campus admin", "Approved"]} current={approval.status === "pending_hod" ? 0 : approval.status === "pending_admin" ? 1 : 2} /><TextArea label="Remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional note for coordinator" /><div className="form-actions"><Button variant="danger" onClick={() => decide("reject")}><X size={14} /> Reject</Button><Button onClick={() => decide("approve")}><Check size={14} /> Approve</Button></div></Modal>}
    {registerEvent && <Modal title={`Register · ${registerEvent.title}`} onClose={() => setRegisterEvent(null)}><div className="review-summary"><p>{showDate(registerEvent.date)} · {registerEvent.startTime} · {venueName(registerEvent.venueId)}</p><small>{registerEvent.maxParticipants - getAll("registrations").filter((x) => x.eventId === registerEvent.id).length} seats remaining</small></div><form onSubmit={register}><div className="form-grid">{registerEvent.allowTeams && <><Input className="span-2" label="Team name" name="teamName" placeholder="e.g. Orbit Makers" /><TextArea className="span-2" label="Teammate register numbers (comma separated)" value={teamMembers} onChange={(e) => setTeamMembers(e.target.value)} placeholder="CSE2024002, CSE2024003" /></>}</div><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setRegisterEvent(null)}>Cancel</Button><Button type="submit">Confirm registration</Button></div></form></Modal>}
    {participantsEvent && <Modal title={`Participants · ${participantsEvent.title}`} onClose={() => setParticipantsEvent(null)} wide><div className="participants-summary"><strong>{getAll("registrations").filter((x) => x.eventId === participantsEvent.id && x.attended).length} / {getAll("registrations").filter((x) => x.eventId === participantsEvent.id).length} checked in</strong><SearchBox value={participantsSearch} onChange={setParticipantsSearch} placeholder="Search participant or team..." /><Button variant="secondary" onClick={() => csvDownload(`${participantsEvent.title.toLowerCase().replaceAll(" ", "-")}-participants.csv`, [["Student", "Register no.", "Team", "Attended", "Token"], ...getAll("registrations").filter((x) => x.eventId === participantsEvent.id).map((x) => [personName(x.studentId), users().find((u) => u.id === x.studentId)?.registerNo, x.teamName || "Individual", x.attended, x.token])])}><Download size={14} /> Export list</Button></div>{(user.role === "Super Admin" || ["Event Coordinator", "Faculty/Staff"].includes(user.role) && participantsEvent.coordinatorId === user.id) && <><div className="scan-token"><Input label="Registration token" value={scanToken} onChange={(e) => setScanToken(e.target.value)} placeholder="Paste registration QR token to check in" /><Button onClick={() => scanAttendance()}><Check size={14} /> Check in</Button></div><InlineQrScanner onScan={(value) => scanAttendance(value)} /></>}<DataTable rows={getAll("registrations").filter((x) => x.eventId === participantsEvent.id && `${personName(x.studentId)} ${x.teamName}`.toLowerCase().includes(participantsSearch.toLowerCase()))} columns={[
      { key: "studentId", label: "Participant", render: (x) => <div><strong>{personName(x.studentId)}</strong><small className="muted" style={{ display: "block" }}>{users().find((u) => u.id === x.studentId)?.registerNo}</small></div> },
      { key: "teamName", label: "Team", render: (x) => x.teamName || "Individual" },
      { key: "attended", label: "Attendance", render: (x) => <Badge status={x.attended ? "completed" : "pending"}>{x.attended ? "Checked in" : "Not checked in"}</Badge> },
      { key: "token", label: "Registration token", render: (x) => <code className="token-code">{x.token}</code> }
    ]} empty="No participants have registered." /></Modal>}
    {registrationQr && <Modal title={`Your event QR · ${registrationQr.event.title}`} onClose={() => setRegistrationQr(null)}><div className="registration-qr"><QRCodeSVG value={registrationQr.registration.token} size={210} level="M" /><strong>{personName(registrationQr.registration.studentId)}</strong><span>{registrationQr.registration.teamName || "Individual registration"}</span><code>{registrationQr.registration.token}</code><small>Show this code to the event coordinator when you arrive.</small></div></Modal>}
    {certificate && <Modal title="Certificate of participation" onClose={() => setCertificate(null)} wide><div className="certificate" id="print-certificate"><span className="eyebrow">CAMPUSSPHERE · CERTIFICATE OF PARTICIPATION</span><h1>Certificate</h1><p>This is proudly presented to</p><strong className="cert-student">{personName(certificate.registration.studentId)}</strong><p>for participating in <strong>{certificate.event.title}</strong></p><p>{showDate(certificate.event.date)} · {projectInfo.collegeName}</p><div className="certificate-signatures"><span>_________________<small>Event coordinator</small></span><b>✦<small>Official seal</small></b><span>_________________<small>Campus administrator</small></span></div><small>Certificate ID · CSP-{certificate.event.id.toUpperCase()}-{certificate.registration.id.toUpperCase()}</small></div><div className="form-actions"><Button onClick={() => { document.body.classList.add("print-certificate"); window.addEventListener("afterprint", () => document.body.classList.remove("print-certificate"), { once: true }); window.print(); }}><Printer size={15} /> Print / Save as PDF</Button></div></Modal>}
    {feedbackReg && <Modal title="Share event feedback" onClose={() => setFeedbackReg(null)}><form onSubmit={saveRating}><Select label="Your rating" name="rating" defaultValue="5"><option value="5">★★★★★ · Loved it</option><option value="4">★★★★☆ · Great</option><option value="3">★★★☆☆ · Good</option><option value="2">★★☆☆☆ · Could improve</option><option value="1">★☆☆☆☆ · Not for me</option></Select><TextArea label="What stood out?" name="feedback" placeholder="Share a thought with the organizers..." /><div className="form-actions"><Button type="submit">Submit feedback</Button></div></form></Modal>}
  </>;
}

export function ApprovalsScreen({ user }) {
  const bookings = getAll("bookings").filter((item) =>
    item.status === "pending_hod" && user.role === "HOD" &&
      users().find((person) => person.id === item.requestedBy)?.departmentId === user.departmentId ||
    item.status === "pending_admin" && ["Super Admin", "Campus Administrator"].includes(user.role) ||
    user.role === "Campus Administrator" && item.status === "pending_hod" &&
      getAll("escalations").some((escalation) => escalation.recordId === item.id && escalation.recordType === "Hall booking" && escalation.status === "open"));
  const gatePasses = getAll("gatePasses").filter((item) => item.status === "pending" &&
    (user.role === "Super Admin" ||
      user.role === "HOD" &&
      users().find((person) => person.id === item.studentId)?.departmentId === user.departmentId));
  const events = getAll("events").filter((item) =>
    item.status === "pending_hod" && user.role === "HOD" && item.departmentId === user.departmentId ||
    item.status === "pending_admin" && ["Super Admin", "Campus Administrator"].includes(user.role) ||
    user.role === "Campus Administrator" && item.status === "pending_hod" &&
      getAll("escalations").some((escalation) => escalation.recordId === item.id && escalation.recordType === "Event proposal" && escalation.status === "open"));
  const cards = [
    { title: "Hall bookings", count: bookings.length, to: "/bookings", text: "Review room requests and scheduling decisions." },
    { title: "Gate passes", count: gatePasses.length, to: "/gatepass", text: "Approve or reject student movement requests." },
    { title: "Campus events", count: events.length, to: "/events", text: "Review event proposals and venue availability." }
  ];
  return <>
    <PageHeading eyebrow="REQUEST CENTER" title="Pending approvals" description="Department and campus approvals awaiting your review." />
    <div className="module-grid">{cards.map((card) => <Link className="module-card glass-card" key={card.title} to={card.to}><div className="module-icon"><ClipboardCheck size={22} /></div><h3>{card.title}</h3><p>{card.text}</p><Badge status="pending">{card.count} pending</Badge></Link>)}</div>
  </>;
}

export function NotificationsScreen({ user, refresh }) {
  const rows = getAll("notifications").filter((x) => x.userId === user.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  function mark(item) { update("notifications", item.id, { read: true }); refresh(); }
  function markAll() { rows.filter((x) => !x.read).forEach((x) => update("notifications", x.id, { read: true })); refresh(); }
  return <><PageHeading eyebrow="YOUR CAMPUS INBOX" title="Notifications" description="Approvals, updates and reminders from across your campus." actions={rows.some((x) => !x.read) && <Button variant="secondary" onClick={markAll}><Check size={14} /> Mark all as read</Button>} />
    <div className="notification-list">{rows.map((n) => <Link to={n.link || "/notifications"} key={n.id} className={`notification-card glass-card ${n.read ? "is-read" : ""}`} onClick={() => mark(n)}><span className="notification-icon"><BellIcon /></span><span className="notification-copy"><strong>{n.message}</strong><small>{new Date(n.createdAt).toLocaleString()}</small></span>{!n.read && <i className="unread-dot" />}</Link>)}{!rows.length && <Card className="section-card"><div className="empty-state">You're all caught up. New campus updates will show here.</div></Card>}</div>
  </>;
}
function BellIcon() { return <CalendarCheck size={17} />; }

export function SettingsScreen({ user, toast, refresh }) {
  const setting = getAll("settings")[0];
  const [lat, setLat] = React.useState(String(setting.campusLat)), [lng, setLng] = React.useState(String(setting.campusLng));
  const [radius, setRadius] = React.useState(String(setting.geofenceRadiusM)), [threshold, setThreshold] = React.useState(String(setting.repeatLateThreshold));
  const [picker, setPicker] = React.useState(false), [mapPoint, setMapPoint] = React.useState({ lat: setting.campusLat, lng: setting.campusLng });
  function saveSettings(e) {
    e.preventDefault();
    const latitude = Number(lat), longitude = Number(lng), distance = Number(radius), count = Number(threshold);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) { toast("Enter valid latitude and longitude coordinates.", "error"); return; }
    if (distance < 50 || distance > 10000 || !Number.isInteger(count) || count < 1) { toast("Radius must be 50–10,000 m and repeat threshold must be at least one.", "error"); return; }
    update("settings", "campus", { campusLat: latitude, campusLng: longitude, geofenceRadiusM: distance, repeatLateThreshold: count });
    audit(user.id, "Updated campus settings", `Geofence radius ${distance}m · repeat threshold ${count}`);
    toast("Campus settings saved."); refresh();
  }
  function choosePoint(point) { setMapPoint(point); setLat(point.lat.toFixed(6)); setLng(point.lng.toFixed(6)); }
  return <><PageHeading eyebrow="PREFERENCES & OPERATIONS" title="Campus settings" description="Manage the campus boundary, repeat arrival threshold and demo workspace." />
    <div className="settings-layout"><div className="stack">
      <Card className="section-card"><div className="section-title"><div><h2>Campus geofence</h2><p>Used to label student locations and flag movement without an active pass.</p></div><Button variant="secondary" onClick={() => { setPicker(true); setMapPoint({ lat: Number(lat), lng: Number(lng) }); }}>Pick on map</Button></div>
        <form onSubmit={saveSettings}><div className="form-grid"><Input label="Campus latitude" type="number" step="any" value={lat} onChange={(e) => setLat(e.target.value)} required /><Input label="Campus longitude" type="number" step="any" value={lng} onChange={(e) => setLng(e.target.value)} required /><Input label="Geofence radius (metres)" type="number" min="50" max="10000" value={radius} onChange={(e) => setRadius(e.target.value)} required /><Input label="Repeat-late threshold / month" type="number" min="1" value={threshold} onChange={(e) => setThreshold(e.target.value)} required /></div><div className="form-actions"><Button type="submit">Save campus settings</Button></div></form>
        <div className="map-wrap settings-map"><MapContainer center={[Number(lat), Number(lng)]} zoom={14} scrollWheelZoom={false}><TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><Circle center={[Number(lat), Number(lng)]} radius={Number(radius)} pathOptions={{ color: "#6c5ce7", fillColor: "#6c5ce7", fillOpacity: .1 }} /><Marker position={[Number(lat), Number(lng)]} icon={mapIcon} /></MapContainer></div>
      </Card>
      <Card className="section-card reset-card"><div className="section-title"><div><h2>Reset demo workspace</h2><p>Restore the original seeded users, venues and campus activity.</p></div><RotateCcw size={19} color="var(--danger)" /></div><p className="muted small">Resetting replaces current local demo data in this browser. You will remain signed in.</p><Button variant="danger" onClick={() => { if (!window.confirm("Reset all CampusSphere demo data to the original seed? This cannot be undone.")) return; resetDemoData(); refresh(); toast("Demo data restored."); }}>Reset demo data</Button></Card>
    </div><Card className="section-card setting-info"><div className="section-title"><div><h2>Workspace details</h2><p>Local demo configuration</p></div></div><div className="detail-meta"><span><small>Signed in as</small><strong>{user.name}</strong></span><span><small>Role</small><strong>{user.role}</strong></span><span><small>Departments</small><strong>{getAll("departments").length}</strong></span><span><small>Student accounts</small><strong>{users().filter((x) => x.role === "Student").length}</strong></span><span><small>Venues</small><strong>{getAll("venues").length}</strong></span></div></Card></div>
    {picker && <Modal title="Choose campus location" onClose={() => setPicker(false)} wide><p className="muted small">Click the map to set the centre of your campus geofence.</p><div className="map-wrap"><MapContainer center={[mapPoint.lat, mapPoint.lng]} zoom={14} scrollWheelZoom={false}><TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" /><MapPickerEvents onPick={choosePoint} /><Circle center={[mapPoint.lat, mapPoint.lng]} radius={Number(radius)} pathOptions={{ color: "#6c5ce7", fillColor: "#6c5ce7", fillOpacity: .1 }} /><Marker position={[mapPoint.lat, mapPoint.lng]} icon={mapIcon} /></MapContainer></div><div className="form-actions"><Button variant="secondary" onClick={() => setPicker(false)}>Cancel</Button><Button onClick={() => setPicker(false)}>Use this location</Button></div></Modal>}
  </>;
}

export function ProfileScreen({ user, toast, refresh }) {
  const [currentTheme, setCurrentTheme] = React.useState(themeStore.read());
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (data.password && data.password.length < 10) {
      toast("New password must contain at least 10 characters.", "error"); return;
    }
    if (data.password && data.password !== data.confirmPassword) {
      toast("Passwords do not match.", "error"); return;
    }
    if (supabase && data.password) {
      const { error } = await supabase.auth.updateUser({ password: data.password });
      if (error) { toast(error.message, "error"); return; }
    }
    update("users", user.id, {
      phone: data.phone,
      ...(!supabase && data.password ? { password: data.password } : {})
    });
    toast(data.password ? "Profile and password updated." : "Profile updated.");
    refresh();
  }
  function toggleTheme() {
    const next = currentTheme === "light" ? "dark" : "light";
    setCurrentTheme(next); themeStore.write(next); document.documentElement.dataset.theme = next;
  }
  return <>
    <PageHeading eyebrow="ACCOUNT" title="My profile" description="Manage your details, password and display theme." />
    <div className="settings-layout">
      <Card className="section-card">
        <div className="person-profile-head"><span className="profile-avatar-large">{initials(user.name)}</span><div><h2>{user.name}</h2><p>{user.role}</p></div></div>
        <form onSubmit={submit}>
          <div className="form-grid">
            <Input label="Name" value={user.name} disabled />
            <Input label="Email" value={user.email} disabled />
            <Input label="Phone" name="phone" defaultValue={user.phone || ""} />
            <Input label="Register / staff number" value={user.registerNo || "Not assigned"} disabled />
            <Input label="New password" name="password" type="password" minLength={10} />
            <Input label="Confirm new password" name="confirmPassword" type="password" minLength={10} />
          </div>
          <div className="form-actions"><Button type="submit">Save profile</Button></div>
        </form>
      </Card>
      <Card className="section-card"><div className="section-title"><div><h2>Display theme</h2><p>{currentTheme === "light" ? "Light mode" : "Dark mode"} is active.</p></div></div><Button variant="secondary" onClick={toggleTheme}>{currentTheme === "light" ? "Switch to dark" : "Switch to light"}</Button></Card>
    </div>
  </>;
}

export function DepartmentsScreen({ user, toast, refresh }) {
  const [modal, setModal] = React.useState(null), [search, setSearch] = React.useState("");
  const rows = getAll("departments").filter((dept) => dept.name.toLowerCase().includes(search.toLowerCase()));
  function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try { saveDepartment({ ...data, id: modal?.id }, user); setModal(null); toast("Department saved."); refresh(); }
    catch (error) { toast(error.message, "error"); }
  }
  return <>
    <PageHeading eyebrow="ACADEMIC STRUCTURE" title="Departments" description="Manage campus departments and their members." actions={<Button onClick={() => setModal({})}><Plus size={15} /> Add department</Button>} />
    <div className="toolbar"><SearchBox value={search} onChange={setSearch} placeholder="Search departments..." /></div>
    <Card className="section-card"><DataTable rows={rows} columns={[
      { key: "name", label: "Department", render: (dept) => <strong>{dept.name}</strong> },
      { key: "people", label: "People", render: (dept) => users().filter((person) => person.departmentId === dept.id).length },
      { key: "actions", label: "", render: (dept) => <button className="text-button" onClick={() => setModal(dept)}>Edit</button> }
    ]} /></Card>
    {modal && <Modal title={modal.id ? "Edit department" : "Add department"} onClose={() => setModal(null)}><form onSubmit={submit}><Input label="Department name" name="name" defaultValue={modal.name} required /><div className="form-actions"><Button type="button" variant="secondary" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save</Button></div></form></Modal>}
  </>;
}

export function AuditScreen({ user }) {
  const rows = getAll("auditLogs").slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return <>
    <PageHeading eyebrow="SYSTEM HISTORY" title="Audit log" description="A read-only record of approvals and administrative actions." />
    <Card className="section-card"><DataTable rows={rows} columns={[
      { key: "action", label: "Action", render: (item) => <strong>{item.action}</strong> },
      { key: "details", label: "Details" },
      { key: "userId", label: "Performed by", render: (item) => users().find((person) => person.id === item.userId)?.name || "System" },
      { key: "createdAt", label: "Time", render: (item) => new Date(item.createdAt).toLocaleString() }
    ]} empty="No audit activity yet." /></Card>
  </>;
}

export function ReportsScreen({ user }) {
  const hodDepartment = (record) => record.departmentId === user.departmentId;
  const hodPassDepartment = (record) => getAll("users").find((student) => student.id === record.studentId)?.departmentId === user.departmentId;
  const late = getAll("lateRecords").filter((record) => user.role !== "HOD" || hodDepartment(record));
  const complaints = getAll("complaints").filter((record) => user.role !== "HOD" || hodDepartment(record));
  const passes = getAll("gatePasses").filter((record) => user.role !== "HOD" || hodPassDepartment(record));
  const bookings = getAll("bookings").filter((record) => user.role !== "HOD" ||
    getAll("users").find((person) => person.id === record.requestedBy)?.departmentId === user.departmentId);
  const events = getAll("events").filter((record) => user.role !== "HOD" || hodDepartment(record));
  const eventIds = new Set(events.map((event) => event.id));
  const registrations = getAll("registrations").filter((record) => eventIds.has(record.eventId));
  const reportDepartments = getAll("departments").filter((dept) => user.role !== "HOD" || dept.id === user.departmentId);
  const lateByDepartment = reportDepartments.map((dept) => ({ name: dept.name, value: late.filter((item) => item.departmentId === dept.id).length }));
  const complaintStatus = ["open", "assigned", "in_progress", "resolved"].map((status) => ({ name: status.replaceAll("_", " "), value: complaints.filter((item) => item.status === status).length }));
  function exportAll() {
    const rows = [["Record type", "Record ID", "Person", "Department", "Status", "Date", "Details"]];
    late.forEach((record) => rows.push(["Late arrival", record.id, personName(record.studentId), getDepartmentName(record.departmentId), record.idReturned ? "ID returned" : record.idCollected ? "ID held" : "Recorded", `${record.date} ${record.time}`, record.reason]));
    complaints.forEach((record) => rows.push(["Complaint", record.id, personName(record.raisedBy), getDepartmentName(record.departmentId), record.status, record.createdAt, `${record.category}: ${record.description}`]));
    passes.forEach((record) => rows.push(["Gate pass", record.id, personName(record.studentId), getDepartmentName(getAll("users").find((person) => person.id === record.studentId)?.departmentId), record.status, record.outTime, `${record.reason}; expected return ${record.expectedReturn}`]));
    bookings.forEach((record) => rows.push(["Hall booking", record.id, personName(record.requestedBy), getDepartmentName(getAll("users").find((person) => person.id === record.requestedBy)?.departmentId), record.status, record.date, `${record.purpose}; ${venueName(record.venueId)} ${record.startTime}-${record.endTime}`]));
    events.forEach((record) => rows.push(["Event", record.id, personName(record.coordinatorId), getDepartmentName(record.departmentId), record.status, record.date, `${record.title}; ${getAll("registrations").filter((reg) => reg.eventId === record.id).length} registered`]));
    registrations.forEach((record) => rows.push(["Event attendance", record.id, personName(record.studentId), getDepartmentName(getAll("users").find((person) => person.id === record.studentId)?.departmentId), record.attended ? "Attended" : "Registered", record.attendedAt || "", `Event ${record.eventId}; team ${record.teamName || "individual"}`]));
    csvDownload("campussphere-detailed-reports.csv", rows);
  }
  return <>
    <PageHeading eyebrow="ANALYTICS" title="Reports center" description="Campus-wide reports across every operational module." actions={<Button variant="secondary" onClick={exportAll}><Download size={15} /> Export CSV</Button>} />
    <div className="two-col">
      <Card className="section-card"><div className="section-title"><div><h2>Late arrivals</h2><p>Department-wise volume</p></div></div><div style={{ height: 250 }}><ResponsiveContainer><BarChart data={lateByDepartment}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="value" fill="#6c5ce7" radius={[7, 7, 0, 0]} /></BarChart></ResponsiveContainer></div></Card>
      <Card className="section-card"><div className="section-title"><div><h2>Complaint status</h2><p>Current facilities workload</p></div></div><div style={{ height: 250 }}><ResponsiveContainer><PieChart><Pie data={complaintStatus} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85}>{complaintStatus.map((entry, index) => <Cell key={entry.name} fill={chartColors[index]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer></div></Card>
    </div>
  </>;
}
