import React from "react";
import { AlertTriangle, Bell, BriefcaseBusiness, Megaphone, MessageSquare, Send } from "lucide-react";
import { getAll } from "./data/db.js";
import {
  allowedMessageRecipients,
  assignResponsibility,
  decideLeaveRequest,
  escalateRequest,
  publishAnnouncement,
  reportSecurityIncident,
  reportUnavailableMaterial,
  requestLeave,
  resolveEscalation,
  resolveSecurityReport,
  sendMessage,
  updateResponsibility,
  visibleAnnouncements,
  visibleEscalations,
  visibleLeaveRequests,
  visibleMessages,
  visibleResponsibilities,
  visibleSecurityReports
} from "./services/communications.js";
import { getDepartmentName } from "./utils/index.js";
import { Badge, Button, Card, DataTable, Input, PageHeading, Select, TextArea } from "./components.jsx";

const userName = (id) => getAll("users").find((user) => user.id === id)?.name || "Campus user";
const isAdmin = (role) => ["Super Admin", "Campus Administrator"].includes(role);
const isHod = (role) => role === "HOD";
const isFaculty = (role) => role === "Faculty/Staff";
const isSecurity = (role) => role === "Security Personnel";
const isMaintenance = (role) => role === "Maintenance Staff";

export default function CommunicationsScreen({ user, toast, refresh }) {
  const [remarks, setRemarks] = React.useState("");
  const [announcementScope, setAnnouncementScope] = React.useState(
    isAdmin(user.role) ? "campus" : user.role === "Event Coordinator" ? "event" : "department"
  );
  const recipients = allowedMessageRecipients(user);
  const announcements = visibleAnnouncements(user);
  const messages = visibleMessages(user);
  const leaves = visibleLeaveRequests(user);
  const escalations = visibleEscalations(user);
  const reports = visibleSecurityReports(user);
  const responsibilities = visibleResponsibilities(user);
  const events = getAll("events").filter((event) => event.coordinatorId === user.id && event.status === "approved");
  const assignedUsers = getAll("users").filter((person) =>
    ["HOD", "Faculty/Staff", "Security Personnel", "Maintenance Staff", "Event Coordinator"].includes(person.role)
  );
  const pendingRequests = [
    ...getAll("bookings").filter((item) => item.status.startsWith("pending") &&
      (user.role !== "HOD" || getAll("users").find((person) => person.id === item.requestedBy)?.departmentId === user.departmentId)
    ).map((item) => ({ id: item.id, type: "Hall booking", label: item.purpose })),
    ...getAll("events").filter((item) => item.status.startsWith("pending") &&
      (user.role !== "HOD" || item.departmentId === user.departmentId)
    ).map((item) => ({ id: item.id, type: "Event proposal", label: item.title })),
    ...getAll("gatePasses").filter((item) => item.status === "pending" &&
      (user.role !== "HOD" || getAll("users").find((person) => person.id === item.studentId)?.departmentId === user.departmentId)
    ).map((item) => ({ id: item.id, type: "Gate pass", label: `${userName(item.studentId)} · ${item.reason}` }))
  ];

  function run(action, success) {
    try { action(); toast(success); refresh(); }
    catch (error) { toast(error.message, "error"); }
  }
  function submitAnnouncement(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => publishAnnouncement({
      title: form.get("title"),
      body: form.get("body"),
      scope: announcementScope,
      departmentId: form.get("departmentId"),
      eventId: form.get("eventId")
    }, user), "Announcement published in the app.");
    event.currentTarget.reset();
  }
  function submitMessage(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => sendMessage(form.get("toUserId"), form.get("body"), user), "Message sent.");
    event.currentTarget.reset();
  }
  function submitLeave(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => requestLeave({
      leaveType: form.get("leaveType"),
      startDate: form.get("startDate"),
      endDate: form.get("endDate"),
      reason: form.get("reason")
    }, user), "Leave request sent to your HOD.");
    event.currentTarget.reset();
  }
  function submitEscalation(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const [recordType, recordId] = String(form.get("request") || "").split("|");
    run(() => escalateRequest({
      recordType: recordType || "general",
      recordId: recordId || null,
      note: form.get("note")
    }, user), "Request escalated.");
    event.currentTarget.reset();
  }
  function submitSecurityReport(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => reportSecurityIncident({
      description: form.get("description"),
      location: form.get("location"),
      urgency: form.get("urgency")
    }, user), "Security report sent to campus administrators.");
    event.currentTarget.reset();
  }
  function submitMaterials(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => reportUnavailableMaterial(form.get("description"), user), "Unavailable resource reported.");
    event.currentTarget.reset();
  }
  function submitResponsibility(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    run(() => assignResponsibility({
      title: form.get("title"),
      details: form.get("details"),
      assignedTo: form.get("assignedTo"),
      dueDate: form.get("dueDate")
    }, user), "Responsibility assigned.");
    event.currentTarget.reset();
  }

  return <>
    <PageHeading eyebrow="CAMPUS COMMUNITY" title="Communications" description="Announcements, direct messages, requests and operational follow-up." />
    <div className="communications-grid">
      <Card className="section-card">
        <div className="section-title"><div><h2><Megaphone size={18} /> Announcements</h2><p>In-app updates only; no email or SMS is sent.</p></div></div>
        {["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Event Coordinator"].includes(user.role) && <form className="communications-form" onSubmit={submitAnnouncement}>
          <Select label="Audience" value={announcementScope} onChange={(event) => setAnnouncementScope(event.target.value)}>
            {isAdmin(user.role) && <option value="campus">Campus</option>}
            {["HOD", "Faculty/Staff"].includes(user.role) && <option value="department">My department</option>}
            {user.role === "Event Coordinator" && <option value="event">My event participants</option>}
          </Select>
          {announcementScope === "event" && <Select label="Event" name="eventId" required><option value="">Choose event</option>{events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}</Select>}
          <Input label="Title" name="title" required maxLength={100} />
          <TextArea label="Message" name="body" required maxLength={1000} />
          <Button type="submit"><Bell size={14} /> Publish</Button>
        </form>}
        <DataTable rows={announcements} columns={[
          { key: "title", label: "Announcement", render: (item) => <div><strong>{item.title}</strong><small className="muted" style={{ display: "block" }}>{item.body}</small></div> },
          { key: "scope", label: "Audience", render: (item) => item.scope === "department" ? getDepartmentName(item.departmentId) : item.scope },
          { key: "createdBy", label: "From", render: (item) => userName(item.createdBy) }
        ]} empty="No announcements are available to you." />
      </Card>

      <Card className="section-card">
        <div className="section-title"><div><h2><MessageSquare size={18} /> Direct messages</h2><p>Send a private in-app message to an authorized campus contact.</p></div></div>
        {recipients.length > 0 && <form className="communications-form" onSubmit={submitMessage}>
          <Select label="Recipient" name="toUserId" required><option value="">Choose a contact</option>{recipients.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.role}</option>)}</Select>
          <TextArea label="Message" name="body" maxLength={2000} required />
          <Button type="submit"><Send size={14} /> Send message</Button>
        </form>}
        <DataTable rows={messages} columns={[
          { key: "createdAt", label: "Conversation", render: (item) => <div><strong>{item.fromUserId === user.id ? `To ${userName(item.toUserId)}` : `From ${userName(item.fromUserId)}`}</strong><small className="muted" style={{ display: "block" }}>{item.body}</small></div> },
          { key: "createdAt", label: "Sent", render: (item) => new Date(item.createdAt).toLocaleString() }
        ]} empty="Your messages will appear here." />
      </Card>

      {isFaculty(user.role) && <Card className="section-card">
        <div className="section-title"><div><h2><BriefcaseBusiness size={18} /> Leave requests</h2><p>Submit leave dates and track HOD decisions.</p></div></div>
        <form className="communications-form" onSubmit={submitLeave}>
          <Select label="Leave type" name="leaveType"><option>Personal</option><option>Medical</option><option>Institutional</option><option>Other</option></Select>
          <Input label="Start date" name="startDate" type="date" required />
          <Input label="End date" name="endDate" type="date" required />
          <TextArea label="Reason" name="reason" required maxLength={1000} />
          <Button type="submit">Submit leave request</Button>
        </form>
      </Card>}
      {(isFaculty(user.role) || isHod(user.role) || user.role === "Super Admin") && <Card className="section-card">
        <div className="section-title"><div><h2>Leave request status</h2><p>HOD review is scoped to the assigned department.</p></div></div>
        <DataTable rows={leaves} columns={[
          { key: "requesterId", label: "Requester", render: (item) => <div><strong>{userName(item.requesterId)}</strong><small className="muted" style={{ display: "block" }}>{getDepartmentName(item.departmentId)} · {item.leaveType}</small></div> },
          { key: "dates", label: "Dates", render: (item) => `${item.startDate} – ${item.endDate}` },
          { key: "status", label: "Status", render: (item) => <Badge status={item.status}>{item.status}</Badge> },
          { key: "actions", label: "", render: (item) => isHod(user.role) && item.status === "pending" && <div className="row-actions"><button className="text-button" onClick={() => run(() => decideLeaveRequest(item.id, "approved", remarks, user), "Leave request approved.")}>Approve</button><button className="text-button danger-text" onClick={() => run(() => decideLeaveRequest(item.id, "rejected", remarks, user), "Leave request rejected.")}>Reject</button></div> }
        ]} empty="No leave requests." />
        {isHod(user.role) && leaves.some((item) => item.status === "pending") && <TextArea label="Optional review remarks" value={remarks} onChange={(event) => setRemarks(event.target.value)} />}
      </Card>}

      {(isHod(user.role) || isAdmin(user.role)) && <Card className="section-card">
        <div className="section-title"><div><h2><AlertTriangle size={18} /> Escalations</h2><p>{isHod(user.role) ? "Forward important department requests to Campus Administration." : "Review escalations and raise issues to the Super Admin."}</p></div></div>
        <form className="communications-form" onSubmit={submitEscalation}>
          <Select label="Related request (optional)" name="request"><option value="">General issue</option>{pendingRequests.map((item) => <option key={`${item.type}|${item.id}`} value={`${item.type}|${item.id}`}>{item.type}: {item.label}</option>)}</Select>
          <TextArea label="Reason for escalation" name="note" required maxLength={1000} />
          <Button type="submit">Forward for review</Button>
        </form>
        <DataTable rows={escalations} columns={[
          { key: "note", label: "Escalation", render: (item) => <div><strong>{item.note}</strong><small className="muted" style={{ display: "block" }}>{item.recordType} · from {userName(item.fromUserId)} · to {item.toRole}</small></div> },
          { key: "status", label: "Status", render: (item) => <Badge status={item.status}>{item.status}</Badge> },
          { key: "actions", label: "", render: (item) => item.toRole === user.role && item.status === "open" && <button className="text-button" onClick={() => run(() => resolveEscalation(item.id, user), "Escalation marked reviewed.")}>Mark reviewed</button> }
        ]} empty="No escalations." />
      </Card>}

      {isSecurity(user.role) && <Card className="section-card">
        <div className="section-title"><div><h2><AlertTriangle size={18} /> Report a security concern</h2><p>Submissions notify Campus Administrators in the app.</p></div></div>
        <form className="communications-form" onSubmit={submitSecurityReport}>
          <Input label="Location" name="location" placeholder="Building, gate, or area" />
          <Select label="Urgency" name="urgency"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></Select>
          <TextArea label="Incident details" name="description" minLength={8} required />
          <Button type="submit">Send security report</Button>
        </form>
      </Card>}
      {(isSecurity(user.role) || isAdmin(user.role)) && <Card className="section-card">
        <div className="section-title"><div><h2>Security reports</h2><p>Incident reports and maintenance resource alerts.</p></div></div>
        <DataTable rows={reports} columns={[
          { key: "description", label: "Report", render: (item) => <div><strong>{item.description}</strong><small className="muted" style={{ display: "block" }}>{item.location || "No location"} · {userName(item.reportedBy)}</small></div> },
          { key: "urgency", label: "Urgency", render: (item) => item.urgency },
          { key: "status", label: "Status", render: (item) => <Badge status={item.status}>{item.status}</Badge> },
          { key: "actions", label: "", render: (item) => isAdmin(user.role) && item.status === "open" && <button className="text-button" onClick={() => run(() => resolveSecurityReport(item.id, user), "Report marked reviewed.")}>Mark reviewed</button> }
        ]} empty="No reports." />
      </Card>}

      {isMaintenance(user.role) && <Card className="section-card">
        <div className="section-title"><div><h2>Report unavailable materials</h2><p>Notify campus administrators when required resources are missing.</p></div></div>
        <form className="communications-form" onSubmit={submitMaterials}>
          <TextArea label="Material or resource details" name="description" required maxLength={1000} />
          <Button type="submit">Report unavailable resource</Button>
        </form>
      </Card>}

      {isAdmin(user.role) && <Card className="section-card">
        <div className="section-title"><div><h2><BriefcaseBusiness size={18} /> Assign operational responsibility</h2><p>Assign a campus task and due date to an operational role.</p></div></div>
        <form className="communications-form" onSubmit={submitResponsibility}>
          <Input label="Task" name="title" required maxLength={120} />
          <Select label="Assignee" name="assignedTo" required><option value="">Choose a person</option>{assignedUsers.map((person) => <option key={person.id} value={person.id}>{person.name} · {person.role}</option>)}</Select>
          <Input label="Due date" name="dueDate" type="date" required />
          <TextArea label="Details" name="details" maxLength={1000} />
          <Button type="submit">Assign responsibility</Button>
        </form>
      </Card>}
      <Card className="section-card">
        <div className="section-title"><div><h2>My operational responsibilities</h2><p>Tasks assigned to you or created by you.</p></div></div>
        <DataTable rows={responsibilities} columns={[
          { key: "title", label: "Task", render: (item) => <div><strong>{item.title}</strong><small className="muted" style={{ display: "block" }}>{item.details || "No additional details"}</small></div> },
          { key: "assignedTo", label: "Assigned to", render: (item) => userName(item.assignedTo) },
          { key: "dueDate", label: "Due" },
          { key: "status", label: "Status", render: (item) => <Badge status={item.status}>{item.status.replace("_", " ")}</Badge> },
          { key: "actions", label: "", render: (item) => item.assignedTo === user.id && item.status !== "completed" && <button className="text-button" onClick={() => run(() => updateResponsibility(item.id, item.status === "assigned" ? "in_progress" : "completed", user), "Responsibility updated.")}>{item.status === "assigned" ? "Start" : "Complete"}</button> }
        ]} empty="No responsibilities assigned." />
      </Card>
    </div>
  </>;
}
