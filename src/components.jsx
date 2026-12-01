import React from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { X, Search, ChevronLeft, ChevronRight, Inbox } from "lucide-react";

export function Card({ children, className = "", ...props }) {
  return <section className={`glass-card ${className}`} {...props}>{children}</section>;
}
export function Button({ children, variant = "primary", className = "", ...props }) {
  return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>;
}
export function Input({ label, className = "", ...props }) {
  return <label className={`field ${className}`}>{label && <span>{label}</span>}<input {...props} /></label>;
}
export function Select({ label, children, className = "", ...props }) {
  return <label className={`field ${className}`}>{label && <span>{label}</span>}<select {...props}>{children}</select></label>;
}
export function TextArea({ label, className = "", ...props }) {
  return <label className={`field ${className}`}>{label && <span>{label}</span>}<textarea {...props} /></label>;
}
export function Badge({ children, status, className = "" }) {
  const key = String(status || children).toLowerCase().replaceAll(" ", "_");
  return <span className={`status-pill pill-${key} ${className}`}>{children}</span>;
}
export function Modal({ title, children, onClose, wide = false }) {
  const titleId = React.useId();
  React.useEffect(() => {
    const close = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", close); return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return createPortal(<div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <motion.div role="dialog" aria-modal="true" aria-labelledby={titleId} initial={{ opacity: 0, y: 16, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={`modal glass-card ${wide ? "modal-wide" : ""}`}>
      <header className="modal-header"><h2 id={titleId}>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={18} /></button></header>
      {children}
    </motion.div>
  </div>, document.body);
}
export function StatCard({ label, value, note, icon: Icon, tone = "purple" }) {
  const [shown, setShown] = React.useState(0);
  React.useEffect(() => {
    const target = Number(value) || 0; let current = 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(target); return undefined; }
    const step = Math.max(1, Math.ceil(target / 22));
    const id = setInterval(() => { current = Math.min(target, current + step); setShown(current); if (current >= target) clearInterval(id); }, 22);
    return () => clearInterval(id);
  }, [value]);
  return <Card className="stat-card"><div className={`stat-icon ${tone}`}>{Icon && <Icon size={20} />}</div><div><span className="muted small">{label}</span><strong className="stat-number">{shown}</strong><span className="muted tiny">{note}</span></div></Card>;
}
export function DataTable({ columns, rows, empty = "Nothing to show yet.", pageSize = 8 }) {
  const [page, setPage] = React.useState(0);
  React.useEffect(() => setPage(0), [rows.length]);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const visible = rows.slice(page * pageSize, (page + 1) * pageSize);
  if (!rows.length) return <div className="empty-state"><Inbox size={28} /><strong>All clear</strong><span>{empty}</span></div>;
  return <div className="table-wrap"><table><thead><tr>{columns.map((col) => <th key={col.key}>{col.label}</th>)}</tr></thead>
    <tbody>{visible.map((row, i) => <tr key={row.id || i}>{columns.map((col) => <td key={col.key}>{col.render ? col.render(row) : row[col.key]}</td>)}</tr>)}</tbody></table>
    <div className="table-footer"><span>{rows.length} records · Page {page + 1} of {pages}</span><div><button className="icon-button" aria-label="Previous page" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={17} /></button><button className="icon-button" aria-label="Next page" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}><ChevronRight size={17} /></button></div></div></div>;
}
export function SearchBox({ value, onChange, placeholder = "Search..." }) {
  return <div className="search-box"><Search size={16} /><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></div>;
}
export function PageHeading({ eyebrow, title, description, actions }) {
  return <div className="page-heading"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>{actions && <div className="heading-actions">{actions}</div>}</div>;
}
export function Timeline({ items = [] }) {
  return <div className="timeline">{[...items].reverse().map((item, index) => <div className="timeline-item" key={`${item.at}-${index}`}><i /><div><strong>{item.status.replaceAll("_", " ")}</strong><p>{item.note}</p><small>{new Date(item.at).toLocaleString()}</small></div></div>)}</div>;
}
export function Tabs({ items, value, onChange }) {
  return <div className="switch-tabs" role="tablist">{items.map((item) => <button key={item} role="tab" aria-selected={value === item} className={value === item ? "active" : ""} onClick={() => onChange(item)}>{item}</button>)}</div>;
}
export function Stepper({ steps, current }) {
  return <div className="stepper">{steps.map((step, index) => <div key={step} className={`stepper-step ${index < current ? "done" : ""} ${index === current ? "current" : ""}`}><span>{index < current ? "✓" : index + 1}</span><small>{step}</small></div>)}</div>;
}
export function ProgressRing({ progress, children }) {
  return <span className="progress-ring" style={{ "--progress": `${Math.max(0, Math.min(1, progress)) * 100}%` }}><span>{children}</span></span>;
}
