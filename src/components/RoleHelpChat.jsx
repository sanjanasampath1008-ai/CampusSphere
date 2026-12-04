import React from "react";
import { Bot, MessageCircle, Send, X } from "lucide-react";
import { Link } from "react-router-dom";
import { canAccessModule } from "../services/authorization.js";

const pages = [
  ["People", "people", "/admin/users"],
  ["Classrooms", "classrooms", "/venues"],
  ["Hall bookings", "bookings", "/bookings"],
  ["Late arrivals", "latecomers", "/latecomers"],
  ["Complaints", "complaints", "/complaints"],
  ["Gate passes", "gatepasses", "/gatepass"],
  ["Gate security", "security", "/security"],
  ["Events", "events", "/events"]
];

function answerFor(question, role) {
  const text = question.toLowerCase();
  if (text.includes("access") || text.includes("role") || text.includes("module")) {
    const accessible = pages.filter(([, module]) => canAccessModule(role, module)).map(([label]) => label);
    return `As ${role}, your available modules are: ${accessible.join(", ") || "Dashboard and profile"}. Your navigation only shows modules assigned to your role.`;
  }
  if (text.includes("pass") || text.includes("gate")) {
    if (role === "Student" || role === "Faculty/Staff") return "Open Gate Pass to request a pass and track its status. An authorized HOD reviews student requests. Security verifies approved passes at the gate.";
    if (role === "HOD") return "Open Gate Pass to review requests from your department. You cannot approve your own request.";
    if (role === "Security Personnel") return "Open Gate Security to scan an approved QR code or verify its token, then record exit and return movements. You cannot approve requests.";
    return "Open Gate Pass to monitor or review the requests allowed for your role.";
  }
  if (text.includes("complaint") || text.includes("maintenance")) {
    if (role === "Maintenance Staff") return "Open Complaints to see your assigned tasks. Add work details before marking a task resolved.";
    if (role === "HOD") return "Open Complaints to monitor requests from your department; complaint records are read-only for HODs.";
    return "Open Complaints to submit or track a request. Maintenance Staff update assigned work, while authorized administrators manage assignments.";
  }
  if (text.includes("event") || text.includes("attendance")) {
    if (role === "Student") return "Open Events to browse approved events, register, view your event QR, and check your attendance.";
    if (role === "HOD") return "Open Events to review department proposals and monitor department registrations and attendance.";
    return "Open Events to manage the events assigned to you, review authorized proposals, or record participant attendance.";
  }
  if (text.includes("message") || text.includes("announcement") || text.includes("contact") || text.includes("leave") || text.includes("escalat")) {
    return "Use Communications to view announcements, send permitted messages, submit or review leave requests, and follow escalations.";
  }
  return "I can help with role access, gate passes, complaints, events, announcements, and contacting campus staff. Try asking about one of those topics.";
}

export default function RoleHelpChat({ user }) {
  const [open, setOpen] = React.useState(false);
  const [question, setQuestion] = React.useState("");
  const [messages, setMessages] = React.useState([
    { sender: "helper", text: `Hi ${user.name.split(" ")[0]}! I can guide you through CampusSphere as ${user.role}.` }
  ]);
  const listRef = React.useRef(null);
  React.useEffect(() => {
    if (open) listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);
  function ask(value = question) {
    const prompt = value.trim();
    if (!prompt) return;
    setMessages((items) => [...items, { sender: "you", text: prompt }, { sender: "helper", text: answerFor(prompt, user.role) }]);
    setQuestion("");
  }
  return <>
    <button className="role-help-launcher" type="button" aria-label={open ? "Close role help" : "Open role help"} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      {open ? <X size={19} /> : <MessageCircle size={19} />}<span>{open ? "Close" : "Help"}</span>
    </button>
    {open && <section className="role-help-panel" aria-label="CampusSphere role help">
      <header><span className="role-help-icon"><Bot size={18} /></span><span><strong>CampusSphere Help</strong><small>{user.role} guidance · in-app</small></span><button type="button" aria-label="Close help" onClick={() => setOpen(false)}><X size={17} /></button></header>
      <div className="role-help-messages" ref={listRef} aria-live="polite">
        {messages.map((message, index) => <p className={`role-help-message ${message.sender}`} key={`${index}-${message.sender}`}>{message.text}</p>)}
      </div>
      <div className="role-help-prompts">
        {["What can I access?", "How do gate passes work?", "How do I contact someone?"].map((item) => <button type="button" key={item} onClick={() => ask(item)}>{item}</button>)}
      </div>
      <form className="role-help-form" onSubmit={(event) => { event.preventDefault(); ask(); }}>
        <input aria-label="Ask CampusSphere Help" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about your role..." />
        <button type="submit" aria-label="Send question" disabled={!question.trim()}><Send size={16} /></button>
      </form>
      <Link to="/communications" onClick={() => setOpen(false)}>Open Communications</Link>
    </section>}
  </>;
}
