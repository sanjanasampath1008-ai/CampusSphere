import React from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight, CheckCircle2, Eye, EyeOff, Github, Linkedin, LockKeyhole,
  Mail, Menu, X, QrCode
} from "lucide-react";
import Developers from "../components/Developers.jsx";
import { projectInfo } from "../config/projectInfo.js";
import { getAll, update } from "../data/db.js";
import { supabase } from "../data/supabase.js";
import { authenticate, loginAs, signUpAccount } from "../services/auth.js";

const roles = ["Super Admin", "Campus Administrator", "HOD", "Faculty/Staff", "Student", "Security Personnel", "Maintenance Staff", "Event Coordinator"];

export function PublicNavbar({ theme, onTheme, onAuth }) {
  const [open, setOpen] = React.useState(false);
  const links = [
    ["About", "#about"], ["Modules", "#modules"],
    ["Roles", "#roles"], ["Developers", "#developers"]
  ];
  return (
    <header className="public-navbar">
      <Link className="public-brand" to="/" aria-label="CampusSphere home">
        <span className="public-logo-mark">C</span>
        <span className="public-brand-copy">
          <strong>CampusSphere</strong>
          <small>One connected campus platform.</small>
        </span>
      </Link>
      <nav className={open ? "public-nav open" : "public-nav"} aria-label="Public navigation">
        {links.map(([label, href]) => <a key={label} href={window.location.pathname === "/" ? href : `/${href}`} onClick={() => setOpen(false)}>{label}</a>)}
      </nav>
      <div className="public-nav-actions">
        {onTheme && <button className="theme-toggle" type="button" onClick={onTheme} aria-label="Toggle light and dark theme">◐</button>}
        {onAuth ? <button className="public-login" type="button" onClick={() => onAuth("login")}>Log in</button> : <Link className="public-login" to="/login">Log in</Link>}
        {onAuth ? <button className="button button-primary public-signup" type="button" onClick={() => onAuth("signup")}>Sign up</button> : <Link className="button button-primary public-signup" to="/signup">Sign up</Link>}
        <button className="public-menu" type="button" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      </div>
    </header>
  );
}

function Reveal({ children, className = "", delay = 0 }) {
  return (
    <motion.div className={className} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }}
      viewport={{ once: true, amount: .15 }} transition={{ duration: .45, delay }}>
      {children}
    </motion.div>
  );
}

const modules = [
  { title: "Latecomer management", text: "Record arrivals, track collected ID cards and spot repeat latecomers.", emoji: "⏰" },
  { title: "Classroom information", text: "Check room facilities, capacity and live availability by floor.", emoji: "🏫" },
  { title: "Hall booking", text: "Request a hall, avoid schedule clashes and follow each approval.", emoji: "🗓️" },
  { title: "Gate pass with geo-fencing", text: "Request passes, verify QR codes and check campus boundaries.", emoji: "📍" },
  { title: "Event management", text: "Publish campus events, register teams and record attendance.", emoji: "🎓" },
  { title: "Complaint management", text: "Report campus issues and follow assignment through resolution.", emoji: "🛠️" }
];

const roleDescriptions = [
  ["Super admin", "Manages users, departments, approvals, reports and application settings."],
  ["Campus administrator", "Monitors campus operations, assigns responsibilities, reviews requests and escalates serious issues."],
  ["HOD", "Reviews department requests and events, monitors attendance, and forwards important issues to campus administration."],
  ["Faculty / staff", "Submits leave and OD requests, manages assigned events, raises complaints, and shares department announcements."],
  ["Student", "Requests gate passes, submits event OD requests, registers for events, tracks complaints, and reads campus announcements."],
  ["Security personnel", "Verifies approved passes, records entry and exit, and reports suspicious activity."],
  ["Maintenance staff", "Resolves assigned complaints, uploads completion evidence, and reports unavailable materials."],
  ["Event coordinator", "Creates assigned events, manages registrations and attendance, and publishes event announcements."]
];
const demoAccounts = [
  ["Super admin", "superadmin@campus.edu"],
  ["Admin", "admin@campus.edu"],
  ["HOD · CSE", "hod.cse@campus.edu"],
  ["HOD · ECE", "hod.ece@campus.edu"],
  ["HOD · MECH", "hod.mech@campus.edu"],
  ["HOD · CIVIL", "hod.civil@campus.edu"],
  ["Faculty", "faculty@campus.edu"],
  ["Student", "student@campus.edu"],
  ["Security", "security@campus.edu"],
  ["Maintenance", "maintenance@campus.edu"],
  ["Coordinator", "coordinator@campus.edu"]
];

export function LandingPage({ theme, onTheme, onLogin }) {
  const [authTab, setAuthTab] = React.useState(null);
  const closeAuth = React.useCallback(() => setAuthTab(null), []);
  const openAuth = (tab) => setAuthTab(tab);
  return (
    <div className="public-page" id="home">
      <PublicNavbar theme={theme} onTheme={onTheme} onAuth={openAuth} />
      <main className="public-main">
      <section className="public-hero">
        <div className="public-hero-grid">
          <Reveal className="public-hero-copy">
            <h1>Campus life.<br /><span>Connected.</span></h1>
            <p>CampusSphere brings latecomer tracking, room availability, hall booking, gate passes, events and complaints into a single web app, with the right view for every person on campus.</p>
            <div className="public-hero-actions">
              <button className="button button-primary" type="button" onClick={() => openAuth("signup")}>Create your account <ArrowRight size={16} /></button>
              <button className="button button-secondary" type="button" onClick={() => openAuth("login")}>Log in</button>
            </div>
            <div className="hero-metrics"><span><strong>6</strong> connected modules</span><i /><span><strong>8</strong> user roles</span><i /><span><strong>1</strong> login for everything</span></div>
          </Reveal>
          <div className="hero-preview">
            <div className="preview-glow" />
            <div className="preview-window glass-card">
              <div className="preview-content">
                <div className="preview-top"><span>Campus overview</span><i>Today</i></div>
                <div className="preview-stats">
                  {[["7", "Free rooms now"], ["12", "Pending approvals"], ["5", "Open complaints"]].map(([value, label]) => <div key={label}><strong>{value}</strong><small>{label}</small></div>)}
                </div>
                <div className="preview-chart"><span /><span /><span /><span /><span /><span /><span /></div>
                <div className="preview-ticket"><div className="preview-qr" aria-label="Decorative QR pattern"><QrCode size={38} /></div><div><strong>Gate pass approved</strong><small>Student pass · verified</small><span className="inside-pill">● Inside campus</span></div><b className="ticket-notch" /></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="public-section" id="about">
        <Reveal className="public-section-heading"><span className="eyebrow">About CampusSphere</span><h2>Campus work shouldn’t live in five different registers</h2></Reveal>
        <div className="about-grid">
          <Reveal className="about-card glass-card"><h3>The problem today</h3><ul><li>Manual latecomer and ID card records</li><li>Paper gate passes that are easy to misuse</li><li>Hall clashes and unclear room availability</li><li>Complaints with no tracking</li></ul></Reveal>
          <Reveal className="about-card glass-card"><h3>What CampusSphere does</h3><ul><li>Digital records, approvals and QR verification</li><li>Student and gate-desk campus geofence checks</li><li>Real-time room and hall availability</li><li>In-app notifications and detailed reports</li></ul></Reveal>
        </div>
      </section>

      <section className="public-section" id="modules">
        <Reveal className="public-section-heading"><span className="eyebrow">Connected modules</span><h2>Six modules, one connected system</h2><p>An approved event books its hall, a late gate-pass return creates a latecomer record, and a complaint marks a room as under maintenance.</p></Reveal>
        <div className="module-grid">
          {modules.map((item) => (
            <Reveal className="module-card glass-card" key={item.title}>
              <div className="module-icon" aria-hidden="true">{item.emoji}</div>
              <h3>{item.title}</h3><p>{item.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="public-section how-section">
        <Reveal className="public-section-heading"><span className="eyebrow">How it works</span><h2>From request to resolution</h2></Reveal>
        <div className="steps-grid">
          {[
            ["1", "Log in", "Open your role-based campus workspace."],
            ["2", "Pick a module", "Choose the campus task you need."],
            ["3", "Request or approve", "Send a request or review it in context."],
            ["4", "Track and get notified", "Follow progress from submission to completion."]
          ].map(([number, title, text]) => <Reveal className="step-card" key={title}><span>{number}</span><h3>{title}</h3><p>{text}</p></Reveal>)}
        </div>
      </section>

      <section className="public-section" id="roles">
        <Reveal className="public-section-heading"><span className="eyebrow">Role-based access</span><h2>Built for everyone on campus</h2></Reveal>
        <div className="role-grid">
          {roleDescriptions.map(([role, text]) => <Reveal className="role-card glass-card" key={role}><div className="role-avatar">{role.slice(0, 1)}</div><h3>{role}</h3><p>{text}</p></Reveal>)}
        </div>
      </section>

      <section className="public-section highlights-section">
        <Reveal className="highlights-panel glass-card">
          <div className="public-section-heading left"><span className="eyebrow">Highlights</span><h2>Thoughtful tools for campus life</h2></div>
          <div className="highlight-grid">
            {["QR gate verification", "GPS geo-fencing", "Real-time room availability", "Automatic notifications", "Event certificates", "Reports and CSV export", "Light and dark themes"].map((highlight) => <span className="highlight-chip" key={highlight}><CheckCircle2 size={16} />{highlight}</span>)}
          </div>
          <p className="tech-stack-line">Built with React, Vite, Tailwind CSS, Supabase, QR tools and interactive maps.</p>
        </Reveal>
      </section>

      <div className="public-section"><Developers /></div>
      </main>
      <footer className="public-footer">
        <div className="footer-copyright">© 2026 CampusSphere. Developed by Sanjana S and Rehana Banu N.</div>
      </footer>
      {authTab && <AuthPopup initialTab={authTab} onClose={closeAuth} onLogin={onLogin} />}
    </div>
  );
}

function AuthPopup({ initialTab, onClose, onLogin }) {
  const [tab, setTab] = React.useState(initialTab);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  React.useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose]);

  function changeTab(nextTab) {
    setTab(nextTab);
    setMessage("");
    setError("");
  }

  async function submitLogin(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!emailPattern.test(email.trim())) { setError("Enter a valid campus email address."); return; }
    if (password.length < 6) { setError("Password must be at least 6 characters."); return; }
    setBusy(true);
    try {
      await onLogin(await authenticate(email.trim(), password));
      onClose();
    } catch (err) {
      setError(err.message || "Unable to sign in. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function fillDemo(demoEmail) {
    setEmail(demoEmail);
    setPassword("Pass@123");
    setError("");
    setMessage(`Demo credentials filled for ${demoEmail}.`);
  }

  function submitSignup(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (!data.name?.trim()) { setError("Enter your full name."); return; }
    if (!emailPattern.test(data.email?.trim() || "")) { setError("Enter a valid email address."); return; }
    if (!data.phone?.trim() || data.phone.trim().length < 7) { setError("Enter a valid phone number."); return; }
    if (!["Student", "Faculty/Staff"].includes(data.role)) { setError("Choose Student or Faculty / Staff."); return; }
    if (!data.departmentId) { setError("Choose your department."); return; }
    if (!data.registerNo?.trim()) { setError("Enter your register number or staff ID."); return; }
    if (data.password.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (data.password !== data.confirmPassword) { setError("Passwords do not match."); return; }
    setMessage("Request sent. You can log in once the Super Admin approves your account.");
    event.currentTarget.reset();
  }

  return (
    <div className="auth-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="auth-modal glass-card" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
        <button className="auth-modal-close" type="button" onClick={onClose} aria-label="Close sign-in dialog"><X size={19} /></button>
        <div className="auth-modal-heading">
          <span className="public-logo-mark">C</span>
          <h2 id="auth-modal-title">Welcome to CampusSphere</h2>
        </div>
        <div className="auth-modal-tabs" role="tablist" aria-label="Account action">
          <button type="button" role="tab" aria-selected={tab === "login"} className={tab === "login" ? "active" : ""} onClick={() => changeTab("login")}>Log in</button>
          <button type="button" role="tab" aria-selected={tab === "signup"} className={tab === "signup" ? "active" : ""} onClick={() => changeTab("signup")}>Sign up</button>
        </div>
        {error && <p className="auth-inline-message error" role="alert">{error}</p>}
        {message && <p className="auth-inline-message success" role="status">{message}</p>}
        {tab === "login" ? (
          <form className="auth-popup-form" onSubmit={submitLogin} aria-busy={busy}>
            <label className="field"><span>Email</span><div className="input-icon"><Mail size={16} /><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@campus.edu" disabled={busy} /></div></label>
            <label className="field"><span>Password</span><div className="input-icon"><LockKeyhole size={16} /><input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" disabled={busy} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"} disabled={busy}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
            <div className="auth-popup-links"><Link to="/forgot-password" onClick={onClose}>Forgot password?</Link></div>
            <button type="submit" className="button button-primary auth-submit" disabled={busy}>{busy ? "Signing in..." : "Log in"} {!busy && <ArrowRight size={16} />}</button>
            <div className="demo-login"><span>Quick demo login</span><div>{demoAccounts.map(([label, demoEmail]) => <button key={label} type="button" onClick={() => fillDemo(demoEmail)}>{label}</button>)}</div><small>Password for each role: Pass@123</small></div>
          </form>
        ) : (
          <form className="auth-popup-form signup-form" onSubmit={submitSignup}>
            <label className="field"><span>Full name</span><input name="name" autoComplete="name" required /></label>
            <label className="field"><span>Email</span><input name="email" type="email" autoComplete="email" required /></label>
            <label className="field"><span>Phone</span><input name="phone" type="tel" autoComplete="tel" required /></label>
            <label className="field"><span>Role</span><select name="role" defaultValue="Student"><option>Student</option><option value="Faculty/Staff">Faculty / Staff</option></select></label>
            <label className="field"><span>Department</span><select name="departmentId" required>{getAll("departments").map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>
            <label className="field"><span>Register number or staff ID</span><input name="registerNo" required /></label>
            <label className="field"><span>Password</span><input name="password" type="password" minLength={6} autoComplete="new-password" required /></label>
            <label className="field"><span>Confirm password</span><input name="confirmPassword" type="password" minLength={6} autoComplete="new-password" required /></label>
            <button type="submit" className="button button-primary auth-submit">Send approval request <ArrowRight size={16} /></button>
          </form>
        )}
      </section>
    </div>
  );
}

function AuthLayout({ title, subtitle, children }) {
  return (
    <main className="auth-page">
      <aside className="auth-art">
        <Link className="public-brand" to="/"><span className="public-logo-mark">C</span><span>CampusSphere</span></Link>
        <div><span className="public-eyebrow">SMART CAMPUS OPERATIONS</span><h1>Campus life.<br /><em>Connected.</em></h1><p>Your shared space for smarter campus operations.</p></div>
      </aside>
      <section className="auth-form-side"><div className="auth-card glass-card"><div className="auth-heading"><h2>{title}</h2><p>{subtitle}</p></div>{children}</div></section>
    </main>
  );
}

export function LoginPage({ onLogin, toast, databaseConfigured }) {
  const [email, setEmail] = React.useState(""), [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false), [remember, setRemember] = React.useState(true);
  const [error, setError] = React.useState(""), [busy, setBusy] = React.useState(false);
  async function submit(event) {
    event.preventDefault(); setError("");
    if (!email.trim() || !password) { setError("Enter your campus email and password."); return; }
    setBusy(true);
    try { await onLogin(await authenticate(email, password), remember); }
    catch (err) { setError(err.message); toast(err.message, "error"); }
    finally { setBusy(false); }
  }
  async function quickLogin(userId) {
    setBusy(true); setError("");
    try { await onLogin(await loginAs(userId), true); } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <AuthLayout title="Welcome back" subtitle="Sign in to your campus workspace.">
    {!databaseConfigured && <div className="database-notice">Local demo mode is active.</div>}
    {error && <div className="error-box" role="alert">{error}</div>}
    <form className="auth-form" onSubmit={submit}>
      <label className="field"><span>Campus email</span><div className="input-icon"><Mail size={16} /><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@campus.edu" autoComplete="email" /></div></label>
      <label className="field"><span>Password</span><div className="input-icon"><LockKeyhole size={16} /><input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete="current-password" /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
      <div className="auth-options"><label><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember me</label><Link to="/forgot-password">Forgot password?</Link></div>
      <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? "Signing in..." : "Login"} <ArrowRight size={16} /></button>
    </form>
    <p className="auth-switch">Don’t have an account? <Link to="/signup">Sign up</Link></p>
    <div className="demo-login"><span>QUICK DEMO LOGIN</span><div>{roles.map((role) => {
      const user = getAll("users").find((item) => item.role === role);
      return user ? <button type="button" key={role} disabled={busy} onClick={() => quickLogin(user.id)}>{role}</button> : null;
    })}</div></div>
  </AuthLayout>;
}

export function SignupPage({ toast }) {
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  async function submit(event) {
    event.preventDefault(); setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (data.password.length < 10) { setError("Password must contain at least 10 characters."); return; }
    if (data.password !== data.confirmPassword) { setError("Passwords do not match."); return; }
    if (!data.name.trim() || !data.email.includes("@") || !data.phone.trim()) { setError("Complete all account details."); return; }
    setBusy(true);
    try {
      await signUpAccount({
      name: data.name.trim(), email: data.email.trim().toLowerCase(), phone: data.phone.trim(),
      password: data.password, role: data.role, departmentId: data.departmentId,
      registerNo: data.registerNo.trim(), status: "pending"
      });
      setSuccess(true); toast("Registration submitted for approval.", "success");
    } catch (err) { setError(err.message); toast(err.message, "error"); }
    finally { setBusy(false); }
  }
  if (success) return <AuthLayout title="Registration submitted" subtitle="Your account is waiting for approval.">
    <div className="approval-success"><CheckCircle2 size={34} /><p><strong>Waiting for approval</strong></p><p>A Super Admin must approve your account before you can sign in.</p><Link className="button button-primary" to="/login">Back to login</Link></div>
  </AuthLayout>;
  return <AuthLayout title="Create your account" subtitle="Student and Faculty / Staff accounts require approval.">
    {error && <div className="error-box" role="alert">{error}</div>}
    <form className="auth-form signup-form" onSubmit={submit}>
      <label className="field"><span>Full name</span><input name="name" required /></label>
      <label className="field"><span>Email</span><input name="email" type="email" required /></label>
      <label className="field"><span>Phone</span><input name="phone" type="tel" required /></label>
      <label className="field"><span>Role</span><select name="role" defaultValue="Student"><option>Student</option><option>Faculty/Staff</option></select></label>
      <label className="field"><span>Department</span><select name="departmentId" required>{getAll("departments").map((dept) => <option key={dept.id} value={dept.id}>{dept.name}</option>)}</select></label>
      <label className="field"><span>Register number / Staff ID</span><input name="registerNo" required /></label>
      <label className="field"><span>Password</span><input name="password" type="password" minLength={10} required /></label>
      <label className="field"><span>Confirm password</span><input name="confirmPassword" type="password" minLength={10} required /></label>
      <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? "Submitting..." : "Submit registration"} <ArrowRight size={16} /></button>
    </form>
    <p className="auth-switch">Already have an account? <Link to="/login">Login</Link></p>
  </AuthLayout>;
}

export function ForgotPasswordPage({ toast }) {
  const [step, setStep] = React.useState(1), [email, setEmail] = React.useState("");
  const [error, setError] = React.useState("");
  const [emailSent, setEmailSent] = React.useState(false);
  React.useEffect(() => {
    if (!supabase || !window.location.hash.includes("type=recovery")) return;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (sessionError) { setError(sessionError.message); return; }
      if (!data.session?.user) { setError("This reset link is invalid or has expired. Request a new one."); return; }
      setEmail(data.session.user.email || "");
      setStep(2);
    });
  }, []);
  async function findAccount(event) {
    event.preventDefault();
    if (supabase) {
      setError("");
      try {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/forgot-password`
        });
        if (resetError) { setError(resetError.message); return; }
        setEmailSent(true);
        setStep(3);
      } catch (requestError) {
        setError(requestError.message || "Could not request a password-reset email.");
      }
      return;
    }
    const user = getAll("users").find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) { setError("No CampusSphere account was found with that email."); return; }
    setError(""); setStep(2);
  }
  async function resetPassword(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (data.password.length < 10) { setError("Password must contain at least 10 characters."); return; }
    if (data.password !== data.confirmPassword) { setError("Passwords do not match."); return; }
    if (supabase) {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) { setError(sessionError.message); return; }
        if (!sessionData.session?.user || sessionData.session.user.email?.toLowerCase() !== email.toLowerCase()) {
          setError("Open the password-reset link sent to your email before choosing a new password.");
          return;
        }
        const { error: updateError } = await supabase.auth.updateUser({ password: data.password });
        if (updateError) { setError(updateError.message); return; }
      } catch (updateRequestError) {
        setError(updateRequestError.message || "Could not update your Supabase Auth password.");
        return;
      }
    } else {
      const user = getAll("users").find((item) => item.email.toLowerCase() === email.trim().toLowerCase());
      if (!user) { setError("No CampusSphere account was found with that email."); return; }
      update("users", user.id, { password: data.password });
    }
    setEmailSent(false);
    setStep(4); toast("Password changed successfully.", "success");
  }
  return <AuthLayout title={step === 4 ? "Password reset" : emailSent ? "Check your email" : "Reset your password"} subtitle={step === 1 ? "Enter your campus email to continue." : step === 2 ? "Choose a new password using your verified reset link." : emailSent ? "Use the secure link in your email to set a new password." : "You can now sign in with your new password."}>
    {error && <div className="error-box" role="alert">{error}</div>}
    {step === 1 && <form className="auth-form" onSubmit={findAccount}><label className="field"><span>Campus email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label><button className="button button-primary auth-submit" type="submit">Continue <ArrowRight size={16} /></button></form>}
    {step === 2 && <form className="auth-form" onSubmit={resetPassword}><label className="field"><span>New password</span><input name="password" type="password" minLength={10} required /></label><label className="field"><span>Confirm password</span><input name="confirmPassword" type="password" minLength={10} required /></label><button className="button button-primary auth-submit" type="submit">Set password <ArrowRight size={16} /></button></form>}
    {step === 3 && emailSent && <div className="approval-success"><Mail size={34} /><p>If the address is registered, a secure password-reset link is on its way.</p><button className="text-button" type="button" onClick={() => { setStep(1); setEmailSent(false); }}>Try another email</button></div>}
    {step === 4 && <div className="approval-success"><CheckCircle2 size={34} /><p>Password changed successfully.</p><Link className="button button-primary" to="/login">Go to login</Link></div>}
  </AuthLayout>;
}

export function AboutPage() {
  return <div className="about-page"><header className="page-heading"><div><span className="eyebrow">CAMPUSSPHERE GUIDE</span><h1>About CampusSphere</h1><p>A unified workspace for campus operations, approvals and student services.</p></div></header>
    <section className="glass-card about-copy"><h2>Project description</h2><p>CampusSphere replaces disconnected registers and paper workflows with role-based digital records for late arrivals, rooms, hall bookings, gate passes, events and complaints.</p><h3>Included modules</h3><div className="about-module-list">{modules.map((item) => <span key={item.title}><CheckCircle2 size={15} />{item.title}</span>)}</div></section>
    <Developers compact />
  </div>;
}
