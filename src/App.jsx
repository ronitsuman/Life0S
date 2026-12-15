import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertCircle, ArrowRight, Award, Bell, BellRing, CalendarDays,
  Check, CheckCircle2, ChevronDown, ChevronRight, Circle, Clock3, Cloud,
  CloudOff, CloudUpload, Database, Download, Dumbbell, Flame, Goal,
  LayoutDashboard, ListChecks, LockKeyhole, LogIn, LogOut, Mail, Menu,
  Moon, Pencil, Plus, RefreshCw, ShieldCheck, Sparkles, StickyNote, Sun,
  Target, Trash2, Upload, UserRound, Users, Wallet, X, Zap
} from "lucide-react";
import { apiRequest } from "./api.js";

const DATA_KEY = "lifeos-local-v3";
const GUEST_DATA_KEY = DATA_KEY + ":guest";
const OLD_DATA_KEY = "lifeos-data-v2";
const THEME_KEY = "lifeos-theme-v1";
const LOCAL_REMINDERS_KEY = "lifeos-local-reminders-v1";
const LOCAL_TRIAL_KEY = "lifeos-local-trial-start-v1";
const FREE_TRIAL_DAYS = 5;
const TODAY = () => {
  const date = new Date();
  return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
};
const uid = () => globalThis.crypto?.randomUUID?.() || ("life-" + Date.now() + "-" + Math.random().toString(16).slice(2));
const EMPTY = { goals: [], tasks: [], habits: [], notes: [], challenge: { startedAt: null, checkedDays: [], updatedAt: 0 } };
const AREAS = [
  { label: "Career", icon: Activity, tone: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300" },
  { label: "Health", icon: Dumbbell, tone: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" },
  { label: "Business", icon: Target, tone: "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300" },
  { label: "Finance", icon: Wallet, tone: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
  { label: "Learning", icon: Zap, tone: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300" },
  { label: "Personal", icon: Sparkles, tone: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" }
];
const MAIN_NAV = [
  { id: "home", label: "Overview", short: "Home", icon: LayoutDashboard },
  { id: "goals", label: "My goals", short: "Goals", icon: Target },
  { id: "today", label: "Daily actions", short: "Today", icon: ListChecks },
  { id: "notes", label: "Notes", short: "Notes", icon: StickyNote },
  { id: "settings", label: "Settings", short: "More", icon: Bell }
];
const WEEK_THEMES = [
  "Awareness & direction", "Build your consistency", "Protect your focus",
  "Energy & execution", "Own your next chapter"
];

function normalizeWorkspace(value) {
  const data = value && typeof value === "object" ? value : {};
  const clean = { ...EMPTY };
  for (const name of ["goals", "tasks", "habits", "notes"]) {
    clean[name] = Array.isArray(data[name]) ? data[name].map(item => ({
      ...item,
      id: item.id || uid(),
      updatedAt: Number(item.updatedAt) || 0,
      deletedAt: Number(item.deletedAt) || null
    })) : [];
  }
  const challenge = data.challenge && typeof data.challenge === "object" ? data.challenge : {};
  clean.challenge = {
    startedAt: typeof challenge.startedAt === "string" ? challenge.startedAt : null,
    checkedDays: Array.isArray(challenge.checkedDays) ? [...new Set(challenge.checkedDays)] : [],
    updatedAt: Number(challenge.updatedAt) || 0
  };
  return clean;
}

function loadWorkspace(storageKey = GUEST_DATA_KEY) {
  try {
    const current = localStorage.getItem(storageKey);
    if (current) return normalizeWorkspace(JSON.parse(current));

    // Migrate data from the original unscoped local keys into the guest workspace once.
    if (storageKey === GUEST_DATA_KEY) {
      const legacy = localStorage.getItem(DATA_KEY) || localStorage.getItem(OLD_DATA_KEY);
      if (legacy) {
        const migrated = normalizeWorkspace(JSON.parse(legacy));
        localStorage.setItem(GUEST_DATA_KEY, JSON.stringify(migrated));
        return migrated;
      }
    }
  } catch (error) {
    console.warn("LifeOS local data could not be read.", error);
  }
  return normalizeWorkspace(EMPTY);
}
function hasWorkspaceActivity(workspace) {
  return ["goals", "tasks", "habits", "notes"].some(collection =>
    visible(workspace[collection] || []).length > 0
  ) || Boolean(workspace.challenge?.startedAt);
}
function mergeLocalWorkspaces(baseInput, incomingInput) {
  const base = normalizeWorkspace(baseInput);
  const incoming = normalizeWorkspace(incomingInput);
  return {
    goals: mergeByNewest(base.goals, incoming.goals),
    tasks: mergeByNewest(base.tasks, incoming.tasks),
    habits: mergeByNewest(base.habits, incoming.habits),
    notes: mergeByNewest(base.notes, incoming.notes),
    challenge: (incoming.challenge.updatedAt || 0) >= (base.challenge.updatedAt || 0)
      ? incoming.challenge
      : base.challenge
  };
}
function accountStorageKey(user) {
  return DATA_KEY + ":account:" + user.id;
}

function getLocalTrialStartedAt() {
  try {
    const saved = localStorage.getItem(LOCAL_TRIAL_KEY);
    if (saved && Number.isFinite(new Date(saved).getTime())) return saved;
    const started = new Date().toISOString();
    localStorage.setItem(LOCAL_TRIAL_KEY, started);
    return started;
  } catch {
    return new Date().toISOString();
  }
}
function addDays(value, days) {
  const date = new Date(value);
  date.setDate(date.getDate() + days);
  return date;
}
function remainingTrialDays(end, now = Date.now()) {
  if (!end) return 0;
  return Math.max(0, Math.ceil((new Date(end).getTime() - now) / 86400000));
}
function isPremiumAccount(account, now = Date.now()) {
  if (account?.role === "admin") return true;
  if (account?.plan !== "premium" || account?.subscriptionStatus !== "active") return false;
  return !account.subscriptionExpiresAt || new Date(account.subscriptionExpiresAt).getTime() > now;
}

function localDateLabel(value) {
  if (!value) return "No target date";
  const date = new Date(value + "T00:00:00");
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}
function dateOrdinal(value) {
  if (!value) return 0;
  const parts = value.split("-").map(Number);
  return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
}
function currentDayOfChallenge(challenge) {
  if (!challenge?.startedAt) return 0;
  return Math.max(1, Math.min(35, dateOrdinal(TODAY()) - dateOrdinal(challenge.startedAt) + 1));
}
function visible(items) {
  return items.filter(item => !item.deletedAt);
}
function stamp(item) {
  return { ...item, updatedAt: Date.now(), deletedAt: null };
}
function Field({ label, children, hint }) {
  return <label className="block min-w-0">
    <span className="mb-1.5 block text-[11px] font-semibold text-stone-600 dark:text-stone-300">{label}</span>
    {children}
    {hint && <span className="mt-1.5 block text-[10px] leading-4 text-stone-400">{hint}</span>}
  </label>;
}
const inputClass = "w-full rounded-xl border border-stone-200 bg-[#fbfcfa] px-3.5 py-3 text-xs text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-[#91aa8b] focus:bg-white dark:border-[#344137] dark:bg-[#17221a] dark:text-stone-100 dark:focus:border-[#829f81] dark:focus:bg-[#202d22]";
function Button({ children, variant = "secondary", className = "", ...props }) {
  const styles = {
    primary: "bg-[#426b4b] text-white shadow-sm hover:bg-[#34583d] dark:bg-[#a9c99f] dark:text-[#162419] dark:hover:bg-[#bdd7b5]",
    secondary: "border border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50 dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-200 dark:hover:bg-[#2a392d]",
    ghost: "text-stone-500 hover:bg-stone-100 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-[#2a392d] dark:hover:text-stone-100",
    danger: "bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300"
  };
  return <button className={"inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 " + styles[variant] + " " + className} {...props}>{children}</button>;
}
function Heading({ eyebrow, title, description, action }) {
  return <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <p className="mb-2 text-[9px] font-extrabold uppercase tracking-[.22em] text-[#69876a] dark:text-[#aec9a6]">{eyebrow}</p>
      <h1 className="text-[28px] font-extrabold leading-tight tracking-[-.055em] text-[#202a21] dark:text-stone-50 sm:text-[34px]">{title}</h1>
      <p className="mt-2 max-w-xl text-xs leading-6 text-stone-500 dark:text-stone-400 sm:text-sm">{description}</p>
    </div>
    {action}
  </div>;
}
function Progress({ value = 0, className = "" }) {
  const safe = Math.max(0, Math.min(100, Number(value) || 0));
  return <div className={"h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-[#344137] " + className}><div className="h-full rounded-full bg-gradient-to-r from-[#6d946d] to-[#a2be8e] transition-all duration-500" style={{ width: safe + "%" }} /></div>;
}
function Panel({ children, className = "" }) {
  return <section className={"rounded-[20px] border border-stone-200/80 bg-white p-4 shadow-[0_8px_28px_rgba(36,52,37,.035)] dark:border-[#344137] dark:bg-[#1d2a20] sm:p-5 " + className}>{children}</section>;
}
function EmptyState({ icon: Icon = Sparkles, title, detail, action }) {
  return <div className="flex min-h-40 flex-col items-center justify-center rounded-2xl border border-dashed border-stone-200 bg-[#fafbf9] px-5 py-8 text-center dark:border-[#3b4a3d] dark:bg-[#17221a]">
    <span className="mb-3 grid h-10 w-10 place-items-center rounded-xl bg-[#eaf1e7] text-[#557b59] dark:bg-[#2c3d2e] dark:text-[#b8d2b0]"><Icon size={18} /></span>
    <h3 className="text-xs font-bold text-stone-800 dark:text-stone-100">{title}</h3>
    <p className="mt-1 max-w-xs text-[11px] leading-5 text-stone-400">{detail}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>;
}
function StatusPill({ kind, children }) {
  const classes = {
    cloud: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
    pending: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
    local: "bg-stone-100 text-stone-600 dark:bg-[#303b32] dark:text-stone-300",
    danger: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
  };
  return <span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[9px] font-bold " + (classes[kind] || classes.local)}>{children}</span>;
}
function AppModal({ title, eyebrow, onClose, children, width = "max-w-lg" }) {
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#101710]/55 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-labelledby="lifeos-modal-title" className={"max-h-[94dvh] w-full overflow-y-auto rounded-t-[26px] border border-stone-200 bg-white p-5 shadow-2xl dark:border-[#39483b] dark:bg-[#1d2a20] sm:rounded-[24px] sm:p-6 " + width}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div><p className="text-[9px] font-extrabold tracking-[.22em] text-[#69876a] dark:text-[#aec9a6]">{eyebrow}</p><h2 id="lifeos-modal-title" className="mt-1.5 text-xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">{title}</h2></div>
        <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-xl bg-stone-100 text-stone-500 hover:bg-stone-200 dark:bg-[#2b392e] dark:text-stone-300"><X size={17} /></button>
      </div>
      {children}
    </div>
  </div>;
}
function Topbar({ view, account, syncStatus, onAccount, onTheme, theme, onMenu }) {
  const labels = { home: "Overview", goals: "My goals", today: "Daily actions", notes: "Notes", settings: "Settings", admin: "Admin requests" };
  return <header className="safe-top sticky top-0 z-30 flex h-[66px] items-center justify-between border-b border-stone-200/80 bg-[#f4f7f1]/90 px-4 backdrop-blur-xl dark:border-[#303b31] dark:bg-[#172019]/90 sm:px-7 lg:px-10">
    <div className="flex min-w-0 items-center gap-3">
      <button onClick={onMenu} className="grid h-9 w-9 place-items-center rounded-xl border border-stone-200 bg-white text-stone-600 dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-200 lg:hidden" aria-label="Open menu"><Menu size={17} /></button>
      <div className="flex min-w-0 items-center gap-2 text-xs"><span className="hidden text-stone-400 sm:inline">LifeOS</span><ChevronRight size={13} className="hidden text-stone-300 sm:block" /><strong className="truncate text-stone-800 dark:text-stone-100">{labels[view] || "Overview"}</strong></div>
    </div>
    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
      <div className="hidden sm:block">
        {syncStatus === "synced" ? <StatusPill kind="cloud"><Cloud size={11} /> Synced</StatusPill> :
          syncStatus === "syncing" ? <StatusPill kind="pending"><RefreshCw size={11} className="animate-spin" /> Syncing</StatusPill> :
          syncStatus === "read-only" ? <StatusPill kind="danger"><LockKeyhole size={11}/> View only</StatusPill> :
          account?.status === "pending" ? <StatusPill kind="pending"><Clock3 size={11} /> Awaiting approval</StatusPill> :
          <StatusPill kind="local"><CloudOff size={11} /> Local mode</StatusPill>}
      </div>
      <button onClick={onTheme} className="grid h-9 w-9 place-items-center rounded-xl border border-stone-200 bg-white text-stone-600 hover:border-stone-300 dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-200" aria-label="Toggle theme">{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}</button>
      <button onClick={onAccount} className="flex h-9 items-center gap-2 rounded-xl border border-stone-200 bg-white px-2.5 text-[10px] font-bold text-stone-600 dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-200 sm:px-3">
        <span className="grid h-6 w-6 place-items-center rounded-lg bg-[#dfead8] text-[10px] text-[#426b4b] dark:bg-[#344d37] dark:text-[#c8dec0]">{account?.role === "admin" ? "A" : account?.name?.slice(0, 1)?.toUpperCase() || "Y"}</span>
        <span className="hidden max-w-24 truncate sm:inline">{account?.publicId || "Connect ID"}</span><ChevronDown size={12} />
      </button>
    </div>
  </header>;
}
function Sidebar({ view, account, onNavigate, onAccount }) {
  const items = [...MAIN_NAV, ...(account?.role === "admin" ? [{ id: "admin", label: "Admin requests", icon: Users }] : [])];
  return <aside className="fixed inset-y-0 left-0 z-20 hidden w-[252px] flex-col border-r border-stone-200/80 bg-white px-5 py-7 dark:border-[#303b31] dark:bg-[#1c281f] lg:flex">
    <button onClick={() => onNavigate("home")} className="mb-10 flex items-center gap-3 px-2 text-left">
      <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#426b4b] text-xl font-black text-white shadow-sm">L</span>
      <span><strong className="block text-lg font-extrabold tracking-tight text-stone-900 dark:text-stone-50">LifeOS</strong><small className="mt-0.5 block text-[8px] font-extrabold tracking-[.2em] text-stone-400">YOUR PERSONAL SPACE</small></span>
    </button>
    <p className="mb-3 px-3 text-[9px] font-extrabold tracking-[.2em] text-stone-400">YOUR WORKSPACE</p>
    <nav className="space-y-1">
      {items.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => onNavigate(id)} className={"flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-[12px] font-bold transition " + (view === id ? "bg-[#eaf1e7] text-[#3e6244] dark:bg-[#2a3c2d] dark:text-[#c4dabb]" : "text-stone-500 hover:bg-stone-50 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-[#27352a] dark:hover:text-stone-100")}>
        <Icon size={17} strokeWidth={1.9} /><span>{label}</span>
        {id === "goals" && <span className="ml-auto rounded-full bg-white/80 px-2 py-0.5 text-[9px] text-stone-400 dark:bg-[#1b261e]">{account?.status === "approved" ? "∞" : " "}</span>}
      </button>)}
    </nav>
    <div className="mt-auto">
      <div className="mb-5 rounded-2xl bg-[#eef4e9] p-4 dark:bg-[#29392c]">
        <Sparkles size={17} className="mb-3 text-[#648468]" />
        <p className="text-[12px] font-bold leading-5 text-[#354e37] dark:text-[#d4e4ce]">You don't need a perfect day. Just a meaningful next step.</p>
        <p className="mt-3 text-[8px] font-extrabold tracking-[.18em] text-[#849b80]">35 DAYS. ONE DAY AT A TIME.</p>
      </div>
      <button onClick={onAccount} className="flex w-full items-center gap-3 border-t border-stone-100 px-2 pt-4 text-left dark:border-[#303b31]">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[#dfead8] text-xs font-extrabold text-[#426b4b] dark:bg-[#344d37] dark:text-[#c8dec0]">{account?.role === "admin" ? "A" : account?.name?.slice(0, 1)?.toUpperCase() || "Y"}</span>
        <span className="min-w-0 flex-1"><strong className="block truncate text-[11px] text-stone-800 dark:text-stone-100">{account?.name || "Local workspace"}</strong><small className="mt-0.5 block truncate text-[9px] text-stone-400">{account?.publicId || "No account connected"}</small></span>
        <ChevronRight size={14} className="text-stone-300" />
      </button>
    </div>
  </aside>;
}
function MobileNav({ view, account, onNavigate }) {
  const items = [
    ...MAIN_NAV.filter(item => item.id !== "settings"),
    ...(account?.role === "admin" ? [{ id: "admin", short: "Admin", icon: ShieldCheck }] : []),
    { id: "settings", short: "More", icon: Bell }
  ];
  return <nav className={"safe-bottom fixed inset-x-0 bottom-0 z-30 grid border-t border-stone-200 bg-white/95 px-2 pt-2 backdrop-blur-xl dark:border-[#303b31] dark:bg-[#1c281f]/95 lg:hidden "+(items.length===6?"grid-cols-6":"grid-cols-5")}>
    {items.map(({ id, short, icon: Icon }) => <button key={id} onClick={() => onNavigate(id)} className={"flex flex-col items-center gap-1 rounded-xl py-1.5 text-[9px] font-bold " + (view === id ? "text-[#426b4b] dark:text-[#b9d3b0]" : "text-stone-400")}>
      <Icon size={19} strokeWidth={view === id ? 2.4 : 1.7} /><span>{short}</span>
    </button>)}
  </nav>;
}
function ChallengeCard({ challenge, onStart, onCheckin }) {
  const today = TODAY();
  const isStarted = Boolean(challenge.startedAt);
  const checked = challenge.checkedDays.includes(today);
  const done = challenge.checkedDays.filter(dayValue => dateOrdinal(dayValue) >= dateOrdinal(challenge.startedAt || today)).length;
  const isFinished = isStarted && done >= 35;
  const day = isStarted ? Math.min(35, done + (checked ? 0 : 1)) : 1;
  const percent = Math.round(Math.min(35, done) / 35 * 100);
  const week = Math.min(4, Math.floor((Math.max(1, day) - 1) / 7));
  return <section className="relative mb-5 overflow-hidden rounded-[24px] bg-[#203f2d] p-5 text-white shadow-[0_15px_40px_rgba(35,73,45,.15)] sm:p-7">
    <div className="pointer-events-none absolute -right-14 -top-24 h-72 w-72 rounded-full border border-white/10 shadow-[0_0_0_30px_rgba(255,255,255,.025),0_0_0_68px_rgba(255,255,255,.02)]" />
    <div className="relative z-10 grid gap-5 lg:grid-cols-[1fr_265px] lg:items-center">
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2"><span className="rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-extrabold tracking-[.15em] text-[#d4e6ca]">YOUR 35-CHECK-IN RESET</span><span className="inline-flex items-center gap-1 text-[9px] text-[#c2d5c1]"><Flame size={12} /> Progress over perfection</span></div>
        <h2 className="max-w-xl text-[23px] font-extrabold leading-tight tracking-[-.045em] sm:text-[28px]">{isFinished ? "You showed up for 35 days." : "Make the next 35 days count."}</h2>
        <p className="mt-2 max-w-lg text-[11px] leading-5 text-[#c8d9c8] sm:text-xs">{isStarted ? "Day " + day + " of 35 · " + WEEK_THEMES[week] + ". A missed day does not reset your progress. Come back and do the next check-in." : "One daily check-in. A few meaningful actions. A little more consistency than yesterday."}</p>
        <div className="mt-5 max-w-md">
          <div className="mb-2 flex items-center justify-between text-[10px]"><span className="text-[#c4d7c3]">{isStarted ? Math.min(done,35) + " of 35 check-ins complete" : "Your journey starts with one check-in"}</span><strong>{isStarted ? percent + "%" : "35 days"}</strong></div>
          <div className="h-2 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#c7dfaa] transition-all duration-500" style={{ width: (isStarted ? percent : 0) + "%" }} /></div>
        </div>
      </div>
      <div className="relative z-10 rounded-2xl border border-white/10 bg-white/[.07] p-4 backdrop-blur-sm">
        <div className="mb-3 flex items-center justify-between"><span className="text-[10px] font-bold text-[#d2e1cf]">TODAY'S PROMISE</span><CalendarDays size={15} className="text-[#b9d2b0]" /></div>
        {isFinished ? <><div className="mb-3 flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-xl bg-[#d0e4b8] text-[#27462f]"><Award size={20} /></div><div><strong className="block text-sm font-extrabold">Journey complete</strong><span className="mt-1 block text-[9px] text-[#c6d7c5]">35 meaningful check-ins.</span></div></div><Button variant="primary" onClick={onStart} className="w-full !bg-[#d0e4b8] !text-[#27462f] hover:!bg-[#dff0ce]"><RefreshCw size={13}/> Start a new 35-day reset</Button></>
        : isStarted ? <><div className="mb-3 flex items-end justify-between"><div><strong className="text-4xl font-extrabold tracking-tight">{day}<span className="text-base text-[#bfd1bd]">/35</span></strong><p className="mt-1 text-[9px] text-[#c6d7c5]">Next check-in</p></div><div className="grid h-11 w-11 place-items-center rounded-xl bg-[#d0e4b8] text-[#27462f]"><Award size={20} /></div></div><Button variant="primary" onClick={onCheckin} disabled={checked} className="w-full !bg-[#d0e4b8] !text-[#27462f] hover:!bg-[#dff0ce]">{checked ? <><CheckCircle2 size={14} /> Today's check-in done</> : <><Check size={14} /> I showed up today</>}</Button></>
        : <><p className="mb-4 text-sm font-bold text-white">Start small. Stay honest. Keep going.</p><Button variant="primary" onClick={onStart} className="w-full !bg-[#d0e4b8] !text-[#27462f] hover:!bg-[#dff0ce]"><Zap size={14} /> Start my 35-day journey</Button></>}
      </div>
    </div>
    {isStarted && <div className="relative z-10 mt-5 grid grid-cols-7 gap-1.5 sm:grid-cols-14 lg:grid-cols-35">
      {Array.from({ length: 35 }, (_, index) => {
        const isDone = index < Math.min(done,35);
        const isCurrent = !isFinished && index + 1 === day;
        return <div key={index} title={"Check-in " + (index + 1) + (isDone ? " · complete" : "")} className={"grid h-7 place-items-center rounded-lg text-[9px] font-bold " + (isDone ? "bg-[#cfe5b5] text-[#23442d]" : isCurrent ? "border border-[#d1e5b9] bg-white/15 text-white" : "bg-white/[.08] text-[#b9cdb8]")}>{isDone ? <Check size={12} /> : index + 1}</div>;
      })}
    </div>}
  </section>;
}
function TaskRow({ task, onToggle, onDelete }) {
  return <div className="group flex items-center gap-3 border-b border-stone-100 py-3 last:border-0 dark:border-[#303b31]">
    <button onClick={() => onToggle(task.id)} aria-label={task.done ? "Mark incomplete" : "Mark complete"} className={"grid h-[19px] w-[19px] shrink-0 place-items-center rounded-md border transition " + (task.done ? "border-[#5e805f] bg-[#5e805f] text-white dark:border-[#a7c69e] dark:bg-[#a7c69e] dark:text-[#203024]" : "border-stone-300 bg-white text-transparent hover:border-[#739274] dark:border-[#59675a] dark:bg-[#202c22]")}><Check size={12} strokeWidth={3} /></button>
    <span className={"min-w-0 flex-1 text-xs " + (task.done ? "text-stone-400 line-through" : "text-stone-700 dark:text-stone-200")}>{task.text}</span>
    <button onClick={() => onDelete(task.id)} aria-label="Delete action" className="grid h-7 w-7 place-items-center rounded-lg text-stone-300 transition hover:bg-rose-50 hover:text-rose-600 dark:text-stone-600 dark:hover:bg-rose-950/40 sm:opacity-0 sm:group-hover:opacity-100"><Trash2 size={13} /></button>
  </div>;
}
function Dashboard({ data, onNavigate, onStartChallenge, onCheckin, onAddGoal, onAddTask, onToggleTask, onDeleteTask }) {
  const todayTasks = visible(data.tasks).filter(task => task.date === TODAY());
  const completed = todayTasks.filter(task => task.done).length;
  const goals = visible(data.goals).filter(goal => !goal.done);
  const average = goals.length ? Math.round(goals.reduce((sum, goal) => sum + (Number(goal.progress) || 0), 0) / goals.length) : 0;
  const [quickTask, setQuickTask] = useState("");
  return <>
    <Heading eyebrow={new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date()).toUpperCase()} title="A little better than yesterday." description="No pressure to fix everything today. Bas next right step choose karo." action={<Button variant="primary" onClick={onAddGoal}><Plus size={15} /> Add a goal</Button>} />
    <ChallengeCard challenge={data.challenge} onStart={onStartChallenge} onCheckin={onCheckin} />
    <section className="mb-5 grid grid-cols-3 gap-2.5 sm:gap-4">
      {[
        { label: "Active goals", value: goals.length, sub: "Things in motion", icon: Target },
        { label: "Today's actions", value: completed + "/" + todayTasks.length, sub: "Small wins count", icon: CheckCircle2 },
        { label: "Goal progress", value: average + "%", sub: "Average progress", icon: Activity }
      ].map(({ label, value, sub, icon: Icon }) => <Panel key={label} className="!rounded-2xl !p-3 sm:!p-5"><div className="flex items-center justify-between gap-1"><span className="text-[9px] font-bold text-stone-500 dark:text-stone-400 sm:text-[11px]">{label}</span><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#edf3e9] text-[#5b7c5b] dark:bg-[#2d402f] dark:text-[#bbd2b2]"><Icon size={14} /></span></div><p className="mt-3 text-[23px] font-extrabold tracking-tight text-stone-900 dark:text-stone-50 sm:text-[28px]">{value}</p><p className="mt-1 hidden text-[9px] text-stone-400 sm:block">{sub}</p></Panel>)}
    </section>
    <section className="grid gap-4 xl:grid-cols-[1.15fr_.9fr]">
      <Panel>
        <div className="mb-5 flex items-center justify-between"><h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">Goals in motion</h3><button onClick={() => onNavigate("goals")} className="text-[10px] font-bold text-[#648168] dark:text-[#aec9a6]">See all <ArrowRight size={12} className="ml-1 inline" /></button></div>
        {goals.length ? <div className="space-y-5">{goals.slice(0, 4).map(goal => <div key={goal.id}><div className="mb-2 flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate text-xs font-bold text-stone-800 dark:text-stone-100">{goal.title}</p><p className="mt-1 text-[9px] text-stone-400">{goal.area} · {localDateLabel(goal.date)}</p></div><strong className="text-[10px] text-stone-500 dark:text-stone-400">{goal.progress || 0}%</strong></div><Progress value={goal.progress} /></div>)}</div> : <EmptyState icon={Target} title="Give your ambition a name" detail="Pick one meaningful goal. You can refine the plan as you go." action={<Button onClick={onAddGoal}><Plus size={13} /> Create a goal</Button>} />}
      </Panel>
      <Panel>
        <div className="mb-4 flex items-center justify-between"><h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">Today's actions</h3><button onClick={() => onNavigate("today")} className="text-[10px] font-bold text-[#648168] dark:text-[#aec9a6]">Open list <ArrowRight size={12} className="ml-1 inline" /></button></div>
        {todayTasks.length ? todayTasks.slice(0, 5).map(task => <TaskRow key={task.id} task={task} onToggle={onToggleTask} onDelete={onDeleteTask} />) : <EmptyState icon={ListChecks} title="Start with one small action" detail="A short task is easier to begin than a perfect plan." />}
        <form onSubmit={event => { event.preventDefault(); if (quickTask.trim()) { onAddTask(quickTask); setQuickTask(""); } }} className="mt-3 flex gap-2">
          <input className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-[#fafbf9] px-3 py-2.5 text-xs outline-none placeholder:text-stone-400 focus:border-[#91aa8b] dark:border-[#39483b] dark:bg-[#17221a] dark:text-stone-100" value={quickTask} onChange={event => setQuickTask(event.target.value)} placeholder="What matters today?" maxLength={180} required />
          <button aria-label="Add task" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#426b4b] text-white hover:bg-[#34583d] dark:bg-[#a9c99f] dark:text-[#162419]"><Plus size={17} /></button>
        </form>
      </Panel>
    </section>
  </>;
}
function GoalsPage({ goals, onCreate, onEdit, onDelete, onProgress }) {
  const [filter, setFilter] = useState("All");
  const filtered = goals.filter(goal => filter === "All" || goal.area === filter);
  return <>
    <Heading eyebrow="THINK LONG TERM" title="Your goals" description="Big goals feel lighter when you can see the next step." action={<Button variant="primary" onClick={onCreate}><Plus size={15} /> New goal</Button>} />
    <div className="mb-5 flex flex-wrap gap-2">{["All", ...AREAS.map(area => area.label)].map(name => <button key={name} onClick={() => setFilter(name)} className={"rounded-full px-3.5 py-2 text-[10px] font-bold transition " + (filter === name ? "bg-[#426b4b] text-white dark:bg-[#a9c99f] dark:text-[#162419]" : "border border-stone-200 bg-white text-stone-500 hover:border-stone-300 dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-400")}>{name}</button>)}</div>
    {filtered.length ? <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{filtered.map(goal => {
      const area = AREAS.find(item => item.label === goal.area) || AREAS[5];
      const Icon = area.icon;
      return <Panel key={goal.id} className="!p-5">
        <div className="mb-4 flex items-center justify-between gap-2"><span className={"inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[9px] font-bold " + area.tone}><Icon size={12} />{goal.area}</span><div className="flex items-center gap-2"><span className="text-[9px] text-stone-400">{goal.priority} priority</span><button onClick={() => onDelete(goal.id)} aria-label="Delete goal" className="text-stone-300 hover:text-rose-600"><Trash2 size={13} /></button></div></div>
        <h3 className="text-sm font-extrabold leading-6 text-stone-900 dark:text-stone-100">{goal.title}</h3><p className="mt-2 min-h-9 text-[11px] leading-5 text-stone-500 dark:text-stone-400">{goal.note || "Keep moving forward, one step at a time."}</p>
        <div className="mt-4 flex items-center justify-between text-[9px] text-stone-400"><span className="inline-flex items-center gap-1"><CalendarDays size={11} />{localDateLabel(goal.date)}</span><strong className="text-stone-600 dark:text-stone-300">{goal.progress || 0}%</strong></div><Progress value={goal.progress} className="mt-2" />
        <div className="mt-4 flex gap-2"><Button className="flex-1" onClick={() => onProgress(goal.id)} disabled={(goal.progress || 0) >= 100}><Plus size={13} /> Progress</Button><Button variant="ghost" onClick={() => onEdit(goal)}><Pencil size={13} /> Edit</Button></div>
      </Panel>;
    })}</div> : <EmptyState icon={Target} title={filter === "All" ? "No goals yet" : "No " + filter.toLowerCase() + " goals"} detail="Write down what you want to move towards. You don't need the whole plan today." action={<Button variant="primary" onClick={onCreate}><Plus size={14} /> Create your first goal</Button>} />}
  </>;
}
function TodayPage({ tasks, habits, onAddTask, onToggleTask, onDeleteTask, onAddHabit, onToggleHabit, onDeleteHabit }) {
  const [taskText, setTaskText] = useState("");
  const [habitText, setHabitText] = useState("");
  const completed = tasks.filter(task => task.done).length;
  return <>
    <Heading eyebrow="SHOW UP FOR YOURSELF" title="Daily actions" description="Consistency beats intensity. Aaj ka focus simple rakho." />
    <Panel className="mb-4">
      <div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">Today's checklist</h2><p className="mt-1 text-[10px] text-stone-400">{new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p></div><StatusPill kind="cloud">{completed} / {tasks.length} done</StatusPill></div>
      <Progress value={tasks.length ? completed / tasks.length * 100 : 0} className="mb-3" />
      {tasks.length ? tasks.map(task => <TaskRow key={task.id} task={task} onToggle={onToggleTask} onDelete={onDeleteTask} />) : <EmptyState icon={CheckCircle2} title="Nothing on your list yet" detail="Add one action that moves you forward. Small is enough." />}
      <form onSubmit={event => { event.preventDefault(); if (taskText.trim()) { onAddTask(taskText); setTaskText(""); } }} className="mt-3 flex gap-2"><input className={inputClass} value={taskText} onChange={event => setTaskText(event.target.value)} maxLength={180} required placeholder="Add a small action..." /><Button type="submit" variant="primary"><Plus size={14} /> Add</Button></form>
    </Panel>
    <Panel>
      <div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">Daily habits</h2><p className="mt-1 text-[10px] text-stone-400">Your repeatable basics</p></div><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#edf3e9] text-[#5b7c5b] dark:bg-[#2d402f] dark:text-[#bbd2b2]"><Zap size={16} /></span></div>
      <div className="space-y-2">{habits.length ? habits.map(habit => <div key={habit.id} className="group flex items-center gap-3 rounded-xl border border-stone-100 px-3 py-3 dark:border-[#344137]">
        <button onClick={() => onToggleHabit(habit.id)} className={"grid h-[19px] w-[19px] place-items-center rounded-md border " + (habit.completedOn === TODAY() ? "border-[#5e805f] bg-[#5e805f] text-white dark:border-[#a7c69e] dark:bg-[#a7c69e] dark:text-[#203024]" : "border-stone-300 text-transparent dark:border-[#59675a]")}><Check size={12} /></button>
        <span className={"flex-1 text-xs font-semibold " + (habit.completedOn === TODAY() ? "text-stone-400 line-through" : "text-stone-700 dark:text-stone-200")}>{habit.name}</span>
        <span className="text-[9px] text-stone-400">{habit.completedOn === TODAY() ? "Done today" : "Daily"}</span>
        <button onClick={() => onDeleteHabit(habit.id)} aria-label="Delete habit" className="text-stone-300 hover:text-rose-600"><Trash2 size={13} /></button>
      </div>) : <p className="rounded-xl bg-stone-50 px-4 py-5 text-center text-[11px] text-stone-400 dark:bg-[#17221a]">No habits yet. Add a repeatable action below.</p>}</div>
      <form onSubmit={event => { event.preventDefault(); if (habitText.trim()) { onAddHabit(habitText); setHabitText(""); } }} className="mt-3 flex gap-2"><input className={inputClass} value={habitText} onChange={event => setHabitText(event.target.value)} maxLength={90} required placeholder="e.g. 20 minutes of learning" /><Button type="submit"><Plus size={14} /> Add habit</Button></form>
    </Panel>
  </>;
}
function NotesPage({ notes, onCreate, onDelete }) {
  return <>
    <Heading eyebrow="CLEAR YOUR MIND" title="Notes" description="Ideas, reminders and thoughts — sab ek jagah." action={<Button variant="primary" onClick={onCreate}><Plus size={15} /> New note</Button>} />
    {notes.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[...notes].sort((a,b) => (b.updatedAt || 0) - (a.updatedAt || 0)).map(note => <Panel key={note.id} className="flex min-h-40 flex-col !p-5"><div className="mb-3 flex items-start justify-between gap-3"><h3 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">{note.title}</h3><button onClick={() => onDelete(note.id)} aria-label="Delete note" className="text-stone-300 hover:text-rose-600"><Trash2 size={13} /></button></div><p className="flex-1 whitespace-pre-wrap break-words text-[11px] leading-6 text-stone-500 dark:text-stone-400">{note.body}</p><p className="mt-4 inline-flex items-center gap-1 text-[9px] text-stone-400"><Clock3 size={11} />{localDateLabel(new Date(note.updatedAt || Date.now()).toISOString().slice(0,10))}</p></Panel>)}</div> : <EmptyState icon={StickyNote} title="Your page is clear" detail="Capture a thought before it slips away." action={<Button variant="primary" onClick={onCreate}><Plus size={14} /> Write a note</Button>} />}
  </>;
}
function AccountDialog({ account, serverAvailable, syncStatus, onClose, onSuccess, onLogout, onRefresh }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [requestedHandle, setRequestedHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const endpoint = mode === "register" ? "/api/auth/register" : "/api/auth/login";
      const body = mode === "register" ? { name, email, password, requestedHandle } : { email, password };
      const response = await apiRequest(endpoint, { method: "POST", body });
      onSuccess(response.user);
      setMessage(response.message || "You are signed in.");
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (account) return <AppModal title="Your LifeOS ID" eyebrow="ACCOUNT & ACCESS" onClose={onClose}>
    <div className="rounded-2xl bg-[#eef4e9] p-4 dark:bg-[#29392c]">
      <div className="flex items-center justify-between"><span className="text-[9px] font-extrabold tracking-[.17em] text-[#668367] dark:text-[#b7cfaf]">YOUR UNIQUE ID</span><StatusPill kind={account.status === "approved" ? "cloud" : account.status === "pending" ? "pending" : "danger"}>{account.status}</StatusPill></div>
      <p className="mt-2 text-2xl font-extrabold tracking-tight text-[#28422e] dark:text-[#e2efdc]">{account.publicId}</p>
      <p className="mt-1 text-[10px] text-[#6c8269] dark:text-[#c3d7bd]">{account.name} · {account.email}</p>
    </div>
    {account.status === "pending" && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-[11px] leading-5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Your request is waiting for the one LifeOS administrator. You can keep using and saving everything locally. Cloud sync and account-linked reminders activate only after approval.</p>}
    {account.status === "rejected" && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-[11px] leading-5 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200">This ID request was not approved. Your locally saved workspace remains on this device.</p>}
    {account.status === "approved" && <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-[11px] leading-5 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">Your account is approved. Your private workspace can sync to your own MongoDB account record.</p>}
    {message && <p className="mt-3 text-xs text-emerald-700 dark:text-emerald-300">{message}</p>}
    <div className="mt-5 flex flex-wrap justify-between gap-2">
      <Button onClick={onLogout} variant="ghost"><LogOut size={14} /> Sign out</Button>
      <div className="flex gap-2"><Button onClick={onRefresh} disabled={!serverAvailable}><RefreshCw size={13} /> Refresh status</Button><Button onClick={onClose} variant="primary">Done</Button></div>
    </div>
  </AppModal>;
  return <AppModal title={mode === "register" ? "Request your LifeOS ID" : "Welcome back"} eyebrow="YOUR PRIVATE WORKSPACE" onClose={onClose}>
    <div className="mb-5 grid grid-cols-2 rounded-xl bg-stone-100 p-1 dark:bg-[#17221a]">
      <button onClick={() => { setMode("login"); setError(""); }} className={"rounded-lg py-2.5 text-[11px] font-bold " + (mode === "login" ? "bg-white text-stone-800 shadow-sm dark:bg-[#2d3b2f] dark:text-white" : "text-stone-400")}>Sign in</button>
      <button onClick={() => { setMode("register"); setError(""); }} className={"rounded-lg py-2.5 text-[11px] font-bold " + (mode === "register" ? "bg-white text-stone-800 shadow-sm dark:bg-[#2d3b2f] dark:text-white" : "text-stone-400")}>Request an ID</button>
    </div>
    {!serverAvailable && <p className="mb-4 rounded-xl bg-amber-50 p-3 text-[11px] leading-5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">The account server is not reachable right now. You can continue using LifeOS locally; sign-in and approval need the online server.</p>}
    <form onSubmit={submit} className="space-y-3.5">
      {mode === "register" && <>
        <Field label="Your name"><input className={inputClass} value={name} onChange={event => setName(event.target.value)} required minLength={2} maxLength={70} placeholder="Your full name" /></Field>
        <Field label="Preferred ID (optional)" hint="The admin will review your request. LifeOS also generates a unique ID for you."><input className={inputClass} value={requestedHandle} onChange={event => setRequestedHandle(event.target.value)} maxLength={24} pattern="[A-Za-z0-9_-]*" placeholder="e.g. ronit-focus" /></Field>
      </>}
      <Field label="Email address"><input className={inputClass} type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} placeholder="you@example.com" /></Field>
      <Field label="Password" hint={mode === "register" ? "Use at least 12 characters. Never reuse an important password." : undefined}><input className={inputClass} type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={password} onChange={event => setPassword(event.target.value)} required minLength={mode === "register" ? 12 : 1} maxLength={128} placeholder="••••••••••••" /></Field>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-[11px] leading-5 text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
      <Button type="submit" variant="primary" className="w-full" disabled={busy || !serverAvailable}>{busy ? "Please wait…" : mode === "register" ? <><LockKeyhole size={14} /> Send ID request</> : <><LogIn size={14} /> Sign in securely</>}</Button>
    </form>
    <p className="mt-4 text-center text-[10px] leading-5 text-stone-400">Your activity stays local until the administrator approves your ID. Passwords are verified by the server and are never stored in the browser.</p>
  </AppModal>;
}
function GoalDialog({ initial, onSave, onClose }) {
  const [form, setForm] = useState(initial || { title: "", area: "Career", priority: "Medium", date: "", note: "" });
  const update = (key,value) => setForm(prev => ({ ...prev, [key]: value }));
  return <AppModal title={initial ? "Edit your goal" : "Give your goal a name"} eyebrow="MAKE IT REAL" onClose={onClose}>
    <form onSubmit={event => { event.preventDefault(); onSave(form); }} className="space-y-3.5">
      <Field label="Goal name"><input autoFocus className={inputClass} value={form.title} onChange={event => update("title",event.target.value)} required maxLength={120} placeholder="e.g. Become a confident full-stack developer" /></Field>
      <div className="grid grid-cols-2 gap-3"><Field label="Area"><select className={inputClass} value={form.area} onChange={event => update("area",event.target.value)}>{AREAS.map(area => <option key={area.label}>{area.label}</option>)}</select></Field><Field label="Priority"><select className={inputClass} value={form.priority} onChange={event => update("priority",event.target.value)}>{["High","Medium","Low"].map(priority => <option key={priority}>{priority}</option>)}</select></Field></div>
      <Field label="Target date"><input className={inputClass} type="date" value={form.date || ""} onChange={event => update("date",event.target.value)} /></Field>
      <Field label="Why does this matter?"><textarea className={inputClass + " resize-y"} rows={3} maxLength={1000} value={form.note || ""} onChange={event => update("note",event.target.value)} placeholder="Write the reason you want this…" /></Field>
      <div className="flex justify-end gap-2 pt-1"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary"><Check size={14} /> Save goal</Button></div>
    </form>
  </AppModal>;
}
function NoteDialog({ onSave, onClose }) {
  const [title,setTitle]=useState("");const [body,setBody]=useState("");
  return <AppModal title="Capture this thought" eyebrow="CLEAR YOUR MIND" onClose={onClose}>
    <form onSubmit={event=>{event.preventDefault();onSave({title,body});}} className="space-y-3.5">
      <Field label="Title"><input autoFocus className={inputClass} required maxLength={120} value={title} onChange={event=>setTitle(event.target.value)} placeholder="A thought to remember" /></Field>
      <Field label="Your note"><textarea className={inputClass+" resize-y"} required maxLength={5000} rows={6} value={body} onChange={event=>setBody(event.target.value)} placeholder="Write freely…" /></Field>
      <div className="flex justify-end gap-2"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary"><Check size={14}/> Save note</Button></div>
    </form>
  </AppModal>;
}
function AdminPage({ requests, accounts, loading, error, onRefresh, onDecision, onPlanChange }) {
  const [durationDays,setDurationDays] = useState({});
  const remainingDays = expiry => expiry ? Math.max(0,Math.ceil((new Date(expiry).getTime()-Date.now())/86400000)) : null;
  return <>
    <Heading eyebrow="SINGLE-ADMIN CONTROL" title="Admin control centre" description="Approve LifeOS IDs, activate or extend Premium, and cancel subscriptions. Verify payments separately before granting paid access." action={<Button onClick={onRefresh}><RefreshCw size={13}/> Refresh</Button>} />
    <div className="mb-4 grid gap-3 sm:grid-cols-3">
      <Panel><p className="text-[10px] text-stone-400">Pending requests</p><p className="mt-2 text-2xl font-extrabold text-stone-900 dark:text-white">{requests.length}</p></Panel>
      <Panel><p className="text-[10px] text-stone-400">Approved IDs</p><p className="mt-2 text-2xl font-extrabold text-stone-900 dark:text-white">{accounts.length}</p></Panel>
      <Panel><p className="text-[10px] text-stone-400">Active Premium</p><p className="mt-2 text-2xl font-extrabold text-stone-900 dark:text-white">{accounts.filter(user=>user.plan==="premium"&&user.subscriptionStatus==="active"&&(!user.subscriptionExpiresAt||new Date(user.subscriptionExpiresAt)>new Date())).length}</p></Panel>
    </div>
    <Panel className="mb-4">
      <div className="mb-4 flex items-center justify-between"><h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">New ID requests</h2><span className="text-[10px] text-stone-400">Oldest first</span></div>
      {error && <p className="mb-3 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
      {loading ? <p className="py-8 text-center text-xs text-stone-400">Loading requests…</p> :
        requests.length ? <div className="space-y-3">{requests.map(request => <article key={request.id} className="rounded-2xl border border-stone-100 p-4 dark:border-[#344137]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><strong className="text-sm text-stone-900 dark:text-stone-100">{request.publicId}</strong><StatusPill kind="pending">Pending</StatusPill></div><p className="mt-1 text-xs font-semibold text-stone-700 dark:text-stone-300">{request.name}</p><p className="mt-1 break-all text-[10px] text-stone-400">{request.email}</p>{request.requestedHandle && <p className="mt-1 text-[10px] text-stone-400">Preferred ID: {request.requestedHandle}</p>}<p className="mt-1 text-[9px] text-stone-400">Free access ends: {request.trialEndsAt?new Date(request.trialEndsAt).toLocaleDateString("en-IN"):"Not set"}</p></div>
            <div className="flex shrink-0 gap-2"><Button variant="danger" onClick={()=>onDecision(request.id,"rejected")}>Reject</Button><Button variant="primary" onClick={()=>onDecision(request.id,"approved")}><Check size={13}/> Approve ID</Button></div>
          </div>
        </article>)}</div> : <EmptyState icon={Users} title="No pending requests" detail="New account requests will appear here. Approve an ID to enable its cloud workspace." />}
    </Panel>
    <Panel>
      <div className="mb-4"><h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">Subscription management</h2><p className="mt-1 text-[10px] leading-5 text-stone-400">Set the number of days to grant. If Premium is already active, the new days are added after the current expiry. Cancellation removes Premium immediately.</p></div>
      {accounts.length ? <div className="space-y-3">{accounts.map(user=>{
        const expiry=user.subscriptionExpiresAt;
        const premiumActive=user.plan==="premium"&&user.subscriptionStatus==="active"&&(!expiry||new Date(expiry)>new Date());
        const premiumDays=remainingDays(expiry);
        const trialDays=remainingDays(user.trialEndsAt);
        const dayValue=durationDays[user.id]??"30";
        return <article key={user.id} className="rounded-2xl border border-stone-100 p-4 dark:border-[#344137]">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><strong className="text-xs text-stone-800 dark:text-stone-100">{user.publicId}</strong><StatusPill kind={premiumActive?"cloud":"local"}>{premiumActive?"Premium active":"Free plan"}</StatusPill>{user.subscriptionStatus==="cancelled"&&<StatusPill kind="danger">Cancelled</StatusPill>}</div>
              <p className="mt-1 text-[10px] text-stone-500 dark:text-stone-400">{user.name} · {user.email}</p>
              {premiumActive
                ? <p className="mt-2 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">{expiry?premiumDays+" days remaining · Expires "+new Date(expiry).toLocaleDateString("en-IN"):"Active · No expiry set"}</p>
                : <p className="mt-2 text-[10px] text-stone-400">{user.subscriptionStatus==="cancelled"?"Premium cancelled":user.plan==="premium"?"Premium expired"+(expiry?" on "+new Date(expiry).toLocaleDateString("en-IN"):""):"Free trial: "+(trialDays>0?trialDays+" days left": "ended")}</p>}
              {user.trialStartedAt&&<p className="mt-1 text-[9px] text-stone-400">Trial started: {new Date(user.trialStartedAt).toLocaleDateString("en-IN")} · Trial expiry: {new Date(user.trialEndsAt).toLocaleDateString("en-IN")}</p>}
            </div>
            <div className="grid grid-cols-[105px_1fr] items-end gap-2 lg:w-[310px]">
              <Field label="Premium days"><input className={inputClass} type="number" min="1" max="3650" step="1" value={dayValue} onChange={event=>setDurationDays(previous=>({...previous,[user.id]:event.target.value}))}/></Field>
              <Button variant="primary" onClick={()=>onPlanChange(user,"premium",Number(dayValue))} disabled={!Number.isInteger(Number(dayValue))||Number(dayValue)<1||Number(dayValue)>3650}>{premiumActive?"Extend Premium":"Activate Premium"}</Button>
              {premiumActive&&<Button className="col-span-2" variant="danger" onClick={()=>onPlanChange(user,"free")}>Cancel Premium immediately</Button>}
            </div>
          </div>
        </article>;
      })}</div> : <EmptyState icon={Users} title="No approved accounts yet" detail="Approved accounts will appear here for subscription management."/>}
    </Panel>
  </>;
}

const WEEKDAYS = [
  { label: "S", name: "Sun", value: 0 },
  { label: "M", name: "Mon", value: 1 },
  { label: "T", name: "Tue", value: 2 },
  { label: "W", name: "Wed", value: 3 },
  { label: "T", name: "Thu", value: 4 },
  { label: "F", name: "Fri", value: 5 },
  { label: "S", name: "Sat", value: 6 }
];

function ReminderEditor({ initial, onSave, onClose }) {
  const initialMinutes = Math.max(5, Math.min(10080, Number(initial?.intervalMinutes) || 60));
  const initialInterval = initialMinutes % 1440 === 0
    ? { value: initialMinutes / 1440, unit: "days" }
    : initialMinutes % 60 === 0
      ? { value: initialMinutes / 60, unit: "hours" }
      : { value: initialMinutes, unit: "minutes" };
  const [form, setForm] = useState(initial || {
    id: uid(), title: "", message: "", enabled: true, intervalMinutes: 60, anchorDate: TODAY(),
    startTime: "09:00", endTime: "21:00", daysOfWeek: [0,1,2,3,4,5,6],
    contentType: "text", mediaUrl: "", channels: { push: true, popup: true }
  });
  const [intervalValue,setIntervalValue] = useState(String(initialInterval.value));
  const [intervalUnit,setIntervalUnit] = useState(initialInterval.unit);
  const [error, setError] = useState("");
  const multiplier = intervalUnit === "days" ? 1440 : intervalUnit === "hours" ? 60 : 1;
  const intervalMinutes = Number(intervalValue) * multiplier;
  const intervalMin = intervalUnit === "minutes" ? 5 : 1;
  const intervalMax = intervalUnit === "days" ? 7 : intervalUnit === "hours" ? 168 : 10080;
  const intervalStep = intervalUnit === "minutes" ? 5 : 1;
  const update = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
  const toggleDay = value => update("daysOfWeek", form.daysOfWeek.includes(value)
    ? form.daysOfWeek.filter(day => day !== value)
    : [...form.daysOfWeek, value].sort());
  const setPreset = (value,unit) => { setIntervalValue(String(value)); setIntervalUnit(unit); };
  const prettyInterval = intervalMinutes % 1440 === 0
    ? (intervalMinutes / 1440) + (intervalMinutes / 1440 === 1 ? " day" : " days")
    : intervalMinutes % 60 === 0
      ? (intervalMinutes / 60) + (intervalMinutes / 60 === 1 ? " hour" : " hours")
      : intervalMinutes + " minutes";
  function submit(event) {
    event.preventDefault();
    setError("");
    if (!Number.isInteger(intervalMinutes) || intervalMinutes < 5 || intervalMinutes > 10080) {
      return setError("Choose an interval from 5 minutes to 7 days.");
    }
    if (form.endTime <= form.startTime) return setError("End time must be later than start time.");
    if (!form.channels.push && !form.channels.popup) return setError("Choose at least one delivery option.");
    if (form.contentType !== "text" && !/^https:\/\//i.test(form.mediaUrl)) {
      return setError("Use a secure HTTPS link for your image or video.");
    }
    if (!form.daysOfWeek.length) return setError("Choose at least one day.");
    onSave({ ...form, anchorDate: TODAY(), intervalMinutes });
  }
  const choiceClass = selected => "flex min-h-[78px] flex-col items-start gap-1 rounded-xl border p-3 text-left transition " +
    (selected ? "border-[#668866] bg-[#edf4e9] text-[#315537] ring-1 ring-[#668866] dark:border-[#9fbd96] dark:bg-[#2b3d2d] dark:text-[#dcebd5]" :
      "border-stone-200 bg-white text-stone-600 hover:border-stone-300 dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-300");
  return <AppModal title={initial ? "Edit your reminder" : "Create a reminder"} eyebrow="YOUR PERSONAL RHYTHM" onClose={onClose} width="max-w-2xl">
    <form onSubmit={submit} className="space-y-5">
      <div className="rounded-2xl bg-[#f1f5ed] p-4 dark:bg-[#263629]">
        <p className="text-[9px] font-extrabold tracking-[.18em] text-[#678366] dark:text-[#b9d0b1]">01 · WHAT SHOULD LIFEOS REMIND YOU?</p>
        <Field label="Reminder title"><input className={inputClass} required maxLength={80} value={form.title} onChange={event=>update("title",event.target.value)} placeholder="e.g. Take a walk, drink water, review my goal" /></Field>
        <Field label="Message"><textarea className={inputClass+" resize-y"} rows={2} maxLength={240} value={form.message} onChange={event=>update("message",event.target.value)} placeholder="Add a short message that helps you take action…" /></Field>
        <label className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-stone-600 dark:text-stone-300"><input type="checkbox" checked={form.enabled} onChange={event=>update("enabled",event.target.checked)}/> Keep this reminder active</label>
      </div>

      <section className="space-y-3">
        <div><p className="text-[9px] font-extrabold tracking-[.18em] text-[#678366] dark:text-[#b9d0b1]">02 · WHEN SHOULD IT REPEAT?</p><p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">Choose any interval from 5 minutes to 7 days.</p></div>
        <div className="grid grid-cols-[1fr_1fr] gap-2 sm:grid-cols-[1fr_150px]">
          <Field label="Repeat every"><input className={inputClass} type="number" min={intervalMin} max={intervalMax} step={intervalStep} required value={intervalValue} onChange={event=>setIntervalValue(event.target.value)} /></Field>
          <Field label="Time unit"><select className={inputClass} value={intervalUnit} onChange={event=>{setIntervalUnit(event.target.value);setIntervalValue(event.target.value==="minutes"?"30":"1");}}><option value="minutes">Minutes</option><option value="hours">Hours</option><option value="days">Days</option></select></Field>
        </div>
        <div className="flex flex-wrap gap-2">
          {[["15 min",15,"minutes"],["30 min",30,"minutes"],["1 hour",1,"hours"],["2 hours",2,"hours"],["6 hours",6,"hours"],["1 day",1,"days"]].map(([label,value,unit])=><button key={label} type="button" onClick={()=>setPreset(value,unit)} className={"rounded-full border px-3 py-2 text-[10px] font-bold transition "+(intervalUnit===unit&&Number(intervalValue)===value?"border-[#668866] bg-[#edf4e9] text-[#315537] dark:border-[#9fbd96] dark:bg-[#2b3d2d] dark:text-[#dcebd5]":"border-stone-200 text-stone-500 hover:bg-stone-50 dark:border-[#39483b] dark:text-stone-300 dark:hover:bg-[#2b392e]")}>{label}</button>)}
        </div>
        <div className="rounded-xl border border-[#dce7d6] bg-[#f8faf6] px-3 py-2 text-[11px] font-semibold text-[#496d4d] dark:border-[#405640] dark:bg-[#1c2a1f] dark:text-[#c6d9bf]">This reminder repeats every {prettyInterval}.</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Active from"><input className={inputClass} type="time" value={form.startTime} onChange={event=>update("startTime",event.target.value)} /></Field>
          <Field label="Active until"><input className={inputClass} type="time" value={form.endTime} onChange={event=>update("endTime",event.target.value)} /></Field>
        </div>
        <Field label="Repeat on">
          <div className="flex flex-wrap gap-2">{WEEKDAYS.map(day=><button type="button" key={day.value} title={day.name} aria-pressed={form.daysOfWeek.includes(day.value)} onClick={()=>toggleDay(day.value)} className={"grid h-9 w-9 place-items-center rounded-full border text-[11px] font-extrabold transition "+(form.daysOfWeek.includes(day.value)?"border-[#557b59] bg-[#557b59] text-white dark:border-[#a9c99f] dark:bg-[#a9c99f] dark:text-[#162419]":"border-stone-200 bg-white text-stone-400 dark:border-[#39483b] dark:bg-[#202c22]")}>{day.label}</button>)}</div>
        </Field>
      </section>

      <section className="space-y-3">
        <div><p className="text-[9px] font-extrabold tracking-[.18em] text-[#678366] dark:text-[#b9d0b1]">03 · WHAT SHOULD THE ALERT CONTAIN?</p><p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">Pick the format that will get your attention.</p></div>
        <div className="grid grid-cols-3 gap-2">
          {[{id:"text",label:"Text",detail:"A simple message",icon:StickyNote},{id:"image",label:"Image",detail:"Visual reminder",icon:Award},{id:"video",label:"Video",detail:"Play a short clip",icon:Activity}].map(({id,label,detail,icon:Icon})=><button key={id} type="button" aria-pressed={form.contentType===id} onClick={()=>update("contentType",id)} className={choiceClass(form.contentType===id)}><Icon size={17}/><strong className="text-[11px]">{label}</strong><span className="text-[9px] opacity-75">{detail}</span></button>)}
        </div>
        {form.contentType !== "text" && <Field label={form.contentType==="image"?"Image HTTPS link":"Video HTTPS link"} hint="Paste a publicly accessible HTTPS link. Direct file upload is not available in this version.">
          <input className={inputClass} type="url" required value={form.mediaUrl} onChange={event=>update("mediaUrl",event.target.value)} placeholder="https://…" />
        </Field>}
        {form.contentType==="image"&&form.mediaUrl&&/^https:\/\//i.test(form.mediaUrl)&&<img src={form.mediaUrl} alt="Reminder preview" className="max-h-48 w-full rounded-xl border border-stone-200 object-contain dark:border-[#344137]"/>}
        {form.contentType==="video"&&form.mediaUrl&&/^https:\/\//i.test(form.mediaUrl)&&<video src={form.mediaUrl} controls playsInline className="max-h-52 w-full rounded-xl bg-black"/>}
      </section>

      <section className="space-y-3">
        <div><p className="text-[9px] font-extrabold tracking-[.18em] text-[#678366] dark:text-[#b9d0b1]">04 · WHERE SHOULD LIFEOS SHOW IT?</p><p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">Select one or both delivery methods.</p></div>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" aria-pressed={form.channels.push} onClick={()=>update("channels",{...form.channels,push:!form.channels.push})} className={choiceClass(form.channels.push)}><span className="flex items-center gap-2"><BellRing size={17}/><strong className="text-[11px]">Phone notification</strong><span className="ml-auto text-[9px]">{form.channels.push?"Selected":"Select"}</span></span><span className="text-[9px] leading-4 opacity-75">Can arrive while LifeOS is closed, after this device enables notifications.</span></button>
          <button type="button" aria-pressed={form.channels.popup} onClick={()=>update("channels",{...form.channels,popup:!form.channels.popup})} className={choiceClass(form.channels.popup)}><span className="flex items-center gap-2"><LayoutDashboard size={17}/><strong className="text-[11px]">Screen pop-up</strong><span className="ml-auto text-[9px]">{form.channels.popup?"Selected":"Select"}</span></span><span className="text-[9px] leading-4 opacity-75">Appears inside LifeOS while the app is open.</span></button>
        </div>
        {form.contentType==="video"&&form.channels.push&&<p className="rounded-xl bg-amber-50 p-3 text-[10px] leading-5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">A phone notification cannot play the video itself. Tapping it opens the reminder in LifeOS, where the video can play.</p>}
      </section>

      {error&&<p role="alert" className="rounded-xl bg-rose-50 p-3 text-[11px] text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
      <div className="flex flex-col-reverse gap-2 border-t border-stone-100 pt-4 dark:border-[#344137] sm:flex-row sm:justify-end"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary"><Check size={14}/> Save reminder</Button></div>
    </form>
  </AppModal>;
}

function formatReminderInterval(minutes) {
  const value = Number(minutes) || 60;
  if(value % 1440 === 0) return (value / 1440) + (value / 1440 === 1 ? " day" : " days");
  if(value % 60 === 0) return (value / 60) + (value / 60 === 1 ? " hour" : " hours");
  return value + " minutes";
}

function PremiumRemindersPanel({ reminders = [], onSave, pushEnabled }) {
  const [editor,setEditor] = useState(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  async function saveReminder(form) {
    const next = editor?.id
      ? reminders.map(item=>item.id===form.id?form:item)
      : [...reminders,form];
    setBusy(true);setError("");
    try{await onSave(next);setEditor(null);}
    catch(err){setError(err.message||"Could not save reminders.");}
    finally{setBusy(false);}
  }
  async function removeReminder(id) {
    if(!window.confirm("Delete this reminder?"))return;
    setBusy(true);setError("");
    try{await onSave(reminders.filter(item=>item.id!==id));}
    catch(err){setError(err.message||"Could not delete reminder.");}
    finally{setBusy(false);}
  }
  return <Panel className="border-[#d5e2cf] dark:border-[#405640]">
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="mb-1 inline-flex items-center gap-1.5 text-[9px] font-extrabold tracking-[.16em] text-[#628264] dark:text-[#bfd4b7]"><Sparkles size={12}/> PREMIUM REMINDER STUDIO</div><h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">Build your own alerts</h2><p className="mt-1 text-[10px] text-stone-400">Up to 20 reminders · 5 minutes to 7 days · your schedule, your format.</p></div>
      <Button variant="primary" disabled={busy||reminders.length>=20} onClick={()=>setEditor({new:true})}><Plus size={13}/> New reminder</Button>
    </div>
    <div className="mb-4 grid grid-cols-3 gap-2">
      {[{label:"Interval",value:"5 min–7 days"},{label:"Formats",value:"Text / image / video"},{label:"Delivery",value:"Phone / pop-up / both"}].map(item=><div key={item.label} className="rounded-xl bg-[#f5f7f2] p-3 dark:bg-[#263629]"><p className="text-[8px] font-bold uppercase tracking-[.12em] text-stone-400">{item.label}</p><p className="mt-1 text-[10px] font-extrabold text-stone-700 dark:text-stone-200">{item.value}</p></div>)}
    </div>
    {error&&<p className="mb-3 rounded-xl bg-rose-50 p-3 text-[11px] text-rose-700 dark:bg-rose-950/40 dark:text-rose-200">{error}</p>}
    {!pushEnabled&&reminders.some(item=>item.enabled&&item.channels?.push)&&<p className="mb-3 rounded-xl bg-amber-50 p-3 text-[10px] leading-5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Phone notifications are selected in one or more reminders, but this device is not subscribed yet. Enable device notifications in the section below. Screen pop-ups still work while LifeOS is open.</p>}
    {reminders.length ? <div className="space-y-2">{reminders.map(reminder=><article key={reminder.id} className="flex flex-col gap-3 rounded-xl border border-stone-100 p-3 dark:border-[#344137] sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><strong className="text-xs text-stone-800 dark:text-stone-100">{reminder.title}</strong><StatusPill kind={reminder.enabled?"cloud":"local"}>{reminder.enabled?"Active":"Paused"}</StatusPill><StatusPill kind="local">{reminder.contentType}</StatusPill></div>
        <p className="mt-1 text-[10px] text-stone-400">Every {formatReminderInterval(reminder.intervalMinutes)} · {reminder.startTime}–{reminder.endTime} · {reminder.daysOfWeek?.length||0} days / week</p>
        <p className="mt-1 truncate text-[10px] text-stone-500 dark:text-stone-400">{reminder.message||"No message"} · {reminder.channels?.push?"Phone":""}{reminder.channels?.push&&reminder.channels?.popup?" + ":""}{reminder.channels?.popup?"Screen pop-up":""}</p>
      </div>
      <div className="flex shrink-0 gap-2"><Button onClick={()=>setEditor({...reminder})}><Pencil size={12}/> Edit</Button><Button variant="danger" onClick={()=>removeReminder(reminder.id)}><Trash2 size={12}/></Button></div>
    </article>)}</div> : <EmptyState icon={BellRing} title="Make reminders work your way" detail="Create a reminder for any routine, then decide its interval, media and delivery method." action={<Button variant="primary" onClick={()=>setEditor({new:true})}><Plus size={13}/> Create reminder</Button>}/>}
    <p className="mt-4 text-[10px] leading-5 text-stone-400">Phone notifications may show an image preview where the browser supports it. Videos open in LifeOS after the notification is tapped. Screen pop-ups need the app open.</p>
    {editor&&<ReminderEditor initial={editor.new?null:editor} onSave={saveReminder} onClose={()=>setEditor(null)}/>}
    {busy&&<p className="mt-2 text-[10px] text-stone-400">Saving reminder settings…</p>}
  </Panel>;
}

function SubscriptionPanel({ account, canTrack, trialDaysLeft, onUpgrade }) {
  const premium = isPremiumAccount(account);
  if(premium)return <Panel className="border-[#c9dec0] bg-gradient-to-br from-[#eff6e9] to-white dark:border-[#506b4c] dark:from-[#263c2a] dark:to-[#1d2a20]">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="mb-1 inline-flex items-center gap-1.5 text-[9px] font-extrabold tracking-[.18em] text-[#5d805c] dark:text-[#c0d7b4]"><Sparkles size={12}/> LIFEOS PREMIUM</div><h2 className="text-lg font-extrabold text-[#29452f] dark:text-[#eff6ea]">Your system. Your rules.</h2><p className="mt-1 text-[10px] text-[#71866d] dark:text-[#c3d7bc]">Full tracking and personal reminder controls are unlocked.</p></div><StatusPill kind="cloud">Premium active</StatusPill></div>
    <div className="mt-4 grid gap-2 border-t border-[#d8e5d2] pt-3 dark:border-[#405640] sm:grid-cols-3">
      {[["Tracking","No 5-day cap while active"],["Reminders","Up to 20 personal schedules"],["Alerts","Text, image, video + phone / pop-up"]].map(([label,value])=><div key={label}><p className="text-[9px] font-extrabold uppercase tracking-[.12em] text-[#6c8969] dark:text-[#bbd2b2]">{label}</p><p className="mt-1 text-[10px] text-[#61785e] dark:text-[#d0dfc9]">{value}</p></div>)}
    </div>
    {account?.subscriptionExpiresAt&&<p className="mt-3 text-[10px] text-[#71866d] dark:text-[#c3d7bc]">Subscription expires: {new Date(account.subscriptionExpiresAt).toLocaleDateString("en-IN")}</p>}
  </Panel>;
  return <Panel className={canTrack?"border-amber-200 bg-gradient-to-br from-[#fff8e9] to-white dark:border-amber-900/60 dark:from-[#392f1e] dark:to-[#1d2a20]":"border-rose-200 bg-gradient-to-br from-[#fff1ec] to-white dark:border-rose-900/60 dark:from-[#3b2824] dark:to-[#1d2a20]"}>
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><div className="mb-1 inline-flex items-center gap-1.5 text-[9px] font-extrabold tracking-[.18em] text-amber-700 dark:text-amber-300"><Clock3 size={12}/> FREE ACCESS</div>
        <h2 className="text-lg font-extrabold text-stone-900 dark:text-stone-50">{canTrack?trialDaysLeft+" days left of your 5-day access":"Your 5-day free access has ended"}</h2>
        <p className="mt-1 max-w-lg text-[10px] leading-5 text-stone-500 dark:text-stone-400">{canTrack?"Guest and free accounts can track for five days. Premium keeps tracking active and unlocks personal reminder controls.":"Your saved data stays available to view and export. Editing and new cloud sync pause until Premium is activated."}</p>
      </div>
      <Button variant="primary" onClick={onUpgrade}><Sparkles size={13}/> Compare plans</Button>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-2 border-t border-stone-200/70 pt-3 dark:border-[#455044] sm:grid-cols-4">
      {["5-day tracking","One standard reminder","View saved data","Export backup"].map(item=><span key={item} className="text-[9px] font-semibold text-stone-500 dark:text-stone-400"><Check size={11} className="mr-1 inline text-[#648668]"/>{item}</span>)}
    </div>
  </Panel>;
}

function PremiumUpgradeModal({ onClose }) {
  return <AppModal title="Choose how far you want to go" eyebrow="LIFEOS MEMBERSHIP" onClose={onClose} width="max-w-2xl">
    <div className="rounded-2xl bg-[#203f2d] p-5 text-white">
      <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-extrabold tracking-[.16em] text-[#d0e3c4]"><Sparkles size={12}/> LIFEOS PREMIUM</div>
      <h3 className="mt-3 text-2xl font-extrabold tracking-tight">Build a system around your life.</h3>
      <p className="mt-2 text-[11px] leading-5 text-[#d1dfcf]">Keep your tracking active and shape reminders around your schedule, content and preferred alert method.</p>
    </div>
    <div className="my-4 grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-stone-200 p-4 dark:border-[#39483b]">
        <p className="text-[9px] font-extrabold tracking-[.15em] text-stone-400">FREE · NO SUBSCRIPTION</p><h4 className="mt-1 text-xl font-extrabold text-stone-900 dark:text-white">5 days</h4>
        <ul className="mt-3 space-y-2 text-[10px] leading-5 text-stone-500 dark:text-stone-300"><li>• Track goals, tasks and habits</li><li>• One standard reminder</li><li>• After day 5: view and export saved data</li><li>• No custom reminder schedule</li></ul>
      </div>
      <div className="rounded-xl border-2 border-[#789878] bg-[#f3f7ef] p-4 dark:border-[#789878] dark:bg-[#29392c]">
        <p className="text-[9px] font-extrabold tracking-[.15em] text-[#628264] dark:text-[#bfd4b7]">PREMIUM · ACTIVE SUBSCRIPTION</p><h4 className="mt-1 text-xl font-extrabold text-[#29452f] dark:text-white">Personalised</h4>
        <ul className="mt-3 space-y-2 text-[10px] leading-5 text-[#657d62] dark:text-[#c7d8c0]"><li>• Keep tracking while subscription is active</li><li>• Up to 20 custom reminders</li><li>• Any interval from 5 minutes to 7 days</li><li>• Text, image or video reminder content</li><li>• Phone notification, screen pop-up or both</li><li>• Custom active hours and weekdays</li></ul>
      </div>
    </div>
    <div className="rounded-xl bg-amber-50 p-3 text-[10px] leading-5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Payment checkout is not integrated yet. This comparison does not charge you. Premium activation is currently handled manually by the LifeOS administrator after payment verification. Image/video reminders currently use a public HTTPS link; direct upload is not available.</div>
    <div className="mt-4 flex justify-end"><Button variant="primary" onClick={onClose}>Close</Button></div>
  </AppModal>;
}

function ReminderPopup({ reminder, onClose }) {
  if(!reminder)return null;
  return <AppModal title={reminder.title||"LifeOS reminder"} eyebrow="A MOMENT FOR YOU" onClose={onClose}>
    <p className="mb-4 whitespace-pre-wrap text-sm leading-6 text-stone-600 dark:text-stone-300">{reminder.message}</p>
    {reminder.contentType==="image"&&reminder.mediaUrl&&<img src={reminder.mediaUrl} alt={reminder.title} className="max-h-[55vh] w-full rounded-xl object-contain"/>}
    {reminder.contentType==="video"&&reminder.mediaUrl&&<video src={reminder.mediaUrl} controls autoPlay playsInline className="max-h-[55vh] w-full rounded-xl bg-black"/>}
    <div className="mt-5 flex justify-end"><Button variant="primary" onClick={onClose}>Done</Button></div>
  </AppModal>;
}

function SettingsPage({ account, theme, onTheme, localReminders, onLocalReminders, onEnablePush, onEnableLocalNotifications, onDisablePush, pushEnabled, onSync, syncStatus, lastSync, onInstall, onLogout, onRefreshAccount, onUpdatePreferences, onExport, onImport, onClear, isPremium, canTrack, trialDaysLeft, onUpgrade, onSaveReminders }) {
  const preferences = account?.preferences || {};
  const remindersOn = account?.status === "approved" ? preferences.hourlyReminders !== false : localReminders.enabled;
  const [pushBusy,setPushBusy]=useState(false);
  async function toggleReminders() {
    if(!canTrack){onUpgrade();return;}
    if(account?.status==="approved") await onUpdatePreferences({hourlyReminders:!remindersOn});
    else onLocalReminders({...localReminders,enabled:!remindersOn});
  }
  async function togglePush() {
    if(!canTrack){onUpgrade();return;}
    setPushBusy(true);
    try { if(pushEnabled) await onDisablePush(); else await onEnablePush(); }
    finally { setPushBusy(false); }
  }
  return <>
    <Heading eyebrow="YOUR PLAN. YOUR RHYTHM." title="Settings & your data" description="Make your daily system feel personal, keep your data safe and choose how LifeOS checks in." />
    <div className="max-w-3xl space-y-4">
      <SubscriptionPanel account={account} canTrack={canTrack} trialDaysLeft={trialDaysLeft} onUpgrade={onUpgrade}/>
      <Panel>
        <h2 className="mb-3 text-sm font-extrabold text-stone-900 dark:text-stone-100">Your account & cloud sync</h2>
        <div className="flex flex-col gap-3 rounded-xl bg-[#f0f4ed] p-4 dark:bg-[#29392c] sm:flex-row sm:items-center sm:justify-between">
          <div><p className="text-[9px] font-extrabold tracking-[.16em] text-[#688368] dark:text-[#b8d0b0]">LIFEOS ID</p><p className="mt-1 text-lg font-extrabold text-[#28442f] dark:text-[#e0edd9]">{account?.publicId||"Local workspace"}</p><p className="mt-1 text-[10px] text-[#71856e] dark:text-[#bfd2b8]">{account?account.email:"No online account is connected."}</p></div>
          <StatusPill kind={account?.status==="approved"?"cloud":account?.status==="pending"?"pending":"local"}>{account?.status||"local only"}</StatusPill>
        </div>
        {account?.status==="approved"&&<div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-bold text-stone-800 dark:text-stone-100">Private workspace sync</p><p className="mt-1 text-[10px] text-stone-400">{lastSync?"Last sync: "+lastSync.toLocaleString("en-IN"):canTrack?"Your local and cloud workspace will merge.":"Read-only cloud access · Upgrade to resume syncing."}</p></div><Button onClick={onSync} disabled={syncStatus==="syncing"||!canTrack}><RefreshCw size={13} className={syncStatus==="syncing"?"animate-spin":""}/> Sync now</Button></div>}
        {account?.status==="pending"&&<p className="mt-3 text-[11px] leading-5 text-stone-500 dark:text-stone-400">Your ID is waiting for administrator approval. You can keep using your local workspace during the free trial.</p>}
      </Panel>
      {isPremium&&<PremiumRemindersPanel reminders={preferences.reminders||[]} onSave={onSaveReminders} pushEnabled={pushEnabled}/>}
      {!isPremium&&<Panel className="border-dashed border-[#c7d8be] dark:border-[#4b6447]">
        <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#eaf2e5] text-[#557a55] dark:bg-[#2c3d2e] dark:text-[#bdd4b4]"><Sparkles size={18}/></span><div className="min-w-0 flex-1"><h2 className="text-sm font-extrabold text-stone-900 dark:text-stone-100">Custom reminders are a Premium feature</h2><p className="mt-1 text-[10px] leading-5 text-stone-500 dark:text-stone-400">Premium lets you create up to 20 reminders, choose any interval from 5 minutes to 7 days, set active hours and weekdays, and deliver text, image or video reminders through phone notifications, in-app pop-ups or both.</p><Button className="mt-3" variant="primary" onClick={onUpgrade}><Sparkles size={13}/> Explore Premium</Button></div></div>
      </Panel>}
      <Panel>
        <h2 className="mb-4 text-sm font-extrabold text-stone-900 dark:text-stone-100">Standard hourly reminder</h2>
        <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold text-stone-800 dark:text-stone-100">Gentle hourly reset</p><p className="mt-1 text-[10px] text-stone-400">One standard reminder between 09:00 and 21:00.</p></div><button onClick={toggleReminders} disabled={!canTrack} className={"relative h-6 w-11 rounded-full transition disabled:opacity-40 "+(remindersOn?"bg-[#517a55]":"bg-stone-300 dark:bg-[#4b574c]")} aria-label="Toggle hourly reminders"><span className={"absolute top-1 h-4 w-4 rounded-full bg-white transition "+(remindersOn?"left-6":"left-1")}/></button></div>
        {account?.status==="approved"?<div className="mt-4 flex flex-col gap-3 border-t border-stone-100 pt-4 dark:border-[#344137] sm:flex-row sm:items-center sm:justify-between"><div><p className="text-xs font-bold text-stone-800 dark:text-stone-100">Background phone notifications</p><p className="mt-1 text-[10px] text-stone-400">{pushEnabled?"This device is subscribed.":"Enable once to get the standard alert when LifeOS is closed."}</p></div><Button variant={pushEnabled?"secondary":"primary"} disabled={pushBusy||!canTrack} onClick={togglePush}>{pushBusy?"Please wait…":pushEnabled?"Disable on this device":<><BellRing size={13}/> Enable notifications</>}</Button></div>:
        <div className="mt-4 flex flex-col gap-3 border-t border-stone-100 pt-4 dark:border-[#344137] sm:flex-row sm:items-center sm:justify-between"><p className="max-w-md text-[10px] leading-5 text-stone-400">While signed out or waiting for approval, local reminders only run while LifeOS is open.</p><Button onClick={onEnableLocalNotifications} disabled={!canTrack}><BellRing size={13}/> Allow device alerts</Button></div>}
      </Panel>
      <Panel>
        <h2 className="mb-3 text-sm font-extrabold text-stone-900 dark:text-stone-100">Appearance & device</h2>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 py-3 dark:border-[#344137]"><div><p className="text-xs font-bold text-stone-800 dark:text-stone-100">Theme</p><p className="mt-1 text-[10px] text-stone-400">Follow your device or choose a fixed mode.</p></div><select className={inputClass+" !w-32"} value={theme} onChange={event=>onTheme(event.target.value)}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 py-3 dark:border-[#344137]"><div><p className="text-xs font-bold text-stone-800 dark:text-stone-100">Install LifeOS</p><p className="mt-1 text-[10px] text-stone-400">Add to Home Screen for app-like use and push support.</p></div><Button onClick={onInstall}>Install guide</Button></div>
        <div className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="text-xs font-bold text-stone-800 dark:text-stone-100">Sign out</p><p className="mt-1 text-[10px] text-stone-400">Your local data remains saved on this device.</p></div><Button variant="ghost" onClick={onLogout}><LogOut size={13}/> Sign out</Button></div>
      </Panel>
      <Panel>
        <h2 className="mb-2 text-sm font-extrabold text-stone-900 dark:text-stone-100">Backup & privacy</h2>
        <p className="text-[11px] leading-5 text-stone-500 dark:text-stone-400">Your data stays available to view after a free trial ends. Export backups before changing devices. Signing out does not delete the cloud account.</p>
        <div className="mt-4 flex flex-wrap gap-2"><Button onClick={onExport}><Download size={13}/> Export backup</Button><Button onClick={onImport} disabled={!canTrack}><Upload size={13}/> Import backup</Button><Button variant="danger" onClick={onClear}><Trash2 size={13}/> Clear local data</Button></div>
      </Panel>
    </div>
  </>;
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - base64String.length % 4) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

export default function App() {
  const [localStorageKey,setLocalStorageKey] = useState(GUEST_DATA_KEY);
  const [data,setData] = useState(() => loadWorkspace(GUEST_DATA_KEY));
  const [theme,setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "system");
  const [localReminders,setLocalReminders] = useState(() => {
    try { return {enabled:true,startHour:9,endHour:21,...JSON.parse(localStorage.getItem(LOCAL_REMINDERS_KEY)||"{}")}; }
    catch { return {enabled:true,startHour:9,endHour:21}; }
  });
  const [auth,setAuth] = useState({loading:true,serverAvailable:false,user:null});
  const [view,setView] = useState("home");
  const [accountOpen,setAccountOpen] = useState(false);
  const [goalModal,setGoalModal] = useState(null);
  const [noteModal,setNoteModal] = useState(false);
  const [toast,setToast] = useState("");
  const [mobileMenu,setMobileMenu] = useState(false);
  const [syncStatus,setSyncStatus] = useState("local");
  const [lastSync,setLastSync] = useState(null);
  const [adminRequests,setAdminRequests] = useState([]);
  const [adminAccounts,setAdminAccounts] = useState([]);
  const [adminLoading,setAdminLoading] = useState(false);
  const [adminError,setAdminError] = useState("");
  const [pushEnabled,setPushEnabled] = useState(false);
  const [upgradeOpen,setUpgradeOpen] = useState(false);
  const [activeReminder,setActiveReminder] = useState(null);
  const [trialNow,setTrialNow] = useState(Date.now());
  const [localTrialStartedAt] = useState(getLocalTrialStartedAt);
  const dataRef = useRef(data);
  const syncReady = useRef(false);
  const syncTimer = useRef(null);
  const toastTimer = useRef(null);
  const lastLocalReminder = useRef("");

  const account = auth.user;
  const isApproved = account?.status === "approved";
  const isAdmin = account?.role === "admin";
  const isPremium = isPremiumAccount(account, trialNow);
  const trialEnd = account?.trialEndsAt || addDays(localTrialStartedAt, FREE_TRIAL_DAYS);
  const canTrack = isPremium || Boolean(trialEnd && new Date(trialEnd).getTime() > trialNow);
  const trialDaysLeft = isPremium ? 0 : remainingTrialDays(trialEnd, trialNow);
  const tasksToday = useMemo(() => visible(data.tasks).filter(task=>task.date===TODAY()),[data.tasks]);
  const activeGoals = useMemo(() => visible(data.goals).filter(goal=>!goal.done),[data.goals]);

  useEffect(()=>{dataRef.current=data;try{localStorage.setItem(localStorageKey,JSON.stringify(data));}catch{notify("Local storage is full. Export a backup.");}},[data,localStorageKey]);
  useEffect(()=>{try{localStorage.setItem(THEME_KEY,theme);}catch{};const root=document.documentElement;const media=window.matchMedia("(prefers-color-scheme: dark)");const apply=()=>root.classList.toggle("dark",theme==="dark"||(theme==="system"&&media.matches));apply();media.addEventListener?.("change",apply);return()=>media.removeEventListener?.("change",apply);},[theme]);
  useEffect(()=>{try{localStorage.setItem(LOCAL_REMINDERS_KEY,JSON.stringify(localReminders));}catch{}},[localReminders]);
  useEffect(()=>{const timer=window.setInterval(()=>setTrialNow(Date.now()),30000);return()=>window.clearInterval(timer);},[]);

  useEffect(()=>{
    let alive=true;
    apiRequest("/api/auth/me").then(response=>{
      if(!alive)return;
      if(response.authenticated&&response.user){
        const key=accountStorageKey(response.user);
        const accountData=loadWorkspace(key);
        const guestData=loadWorkspace(GUEST_DATA_KEY);
        const shouldMergeGuest=hasWorkspaceActivity(guestData)&&window.confirm(
          "This browser has guest-mode activity. Would you like to add that local activity to " +
          response.user.publicId + "? Choose Cancel to keep it separate."
        );
        const nextData=shouldMergeGuest?mergeLocalWorkspaces(accountData,guestData):accountData;
        setLocalStorageKey(key);
        setData(nextData);
        localStorage.setItem(key,JSON.stringify(nextData));
        if(shouldMergeGuest)localStorage.setItem(GUEST_DATA_KEY,JSON.stringify(normalizeWorkspace(EMPTY)));
      }else{
        setLocalStorageKey(GUEST_DATA_KEY);
        setData(loadWorkspace(GUEST_DATA_KEY));
      }
      setAuth({loading:false,serverAvailable:true,user:response.authenticated?response.user:null});
    }).catch(()=>{
      if(alive)setAuth({loading:false,serverAvailable:false,user:null});
    });
    return()=>{alive=false;};
  },[]);

  useEffect(()=>{
    if(!("serviceWorker" in navigator))return;
    navigator.serviceWorker.register("/sw.js").catch(error=>console.warn("Service worker could not be registered.",error));
  },[]);

  useEffect(()=>{
    if(!isApproved){syncReady.current=false;setSyncStatus(account?.status==="pending"?"pending":"local");return;}
    let alive=true;syncReady.current=false;setSyncStatus(canTrack?"syncing":"read-only");
    const load=canTrack
      ? apiRequest("/api/workspace/sync",{method:"POST",body:{data:dataRef.current}})
      : apiRequest("/api/workspace");
    load.then(response=>{
      if(!alive)return;
      const merged=canTrack?normalizeWorkspace(response.data):mergeLocalWorkspaces(dataRef.current,response.data);
      setData(merged);
      syncReady.current=canTrack;
      setSyncStatus(canTrack?"synced":"read-only");
      setLastSync(new Date());
    }).catch(error=>{
      if(!alive)return;
      setSyncStatus(error.status===0?"offline":error.code==="SUBSCRIPTION_REQUIRED"?"read-only":"error");
      notify(error.message);
    });
    return()=>{alive=false;};
  },[account?.id,isApproved,canTrack]);

  useEffect(()=>{
    if(!isApproved||!canTrack||!syncReady.current)return;
    clearTimeout(syncTimer.current);
    syncTimer.current=setTimeout(async()=>{
      try{
        setSyncStatus("syncing");
        const response=await apiRequest("/api/workspace/sync",{method:"POST",body:{data:dataRef.current}});
        const next=normalizeWorkspace(response.data);
        if(JSON.stringify(next)!==JSON.stringify(dataRef.current))setData(next);
        setSyncStatus("synced");setLastSync(new Date());
      }catch(error){setSyncStatus(error.status===0?"offline":error.code==="SUBSCRIPTION_REQUIRED"?"read-only":"error");}
    },1200);
    return()=>clearTimeout(syncTimer.current);
  },[data,isApproved,canTrack]);

  useEffect(()=>{
    const preferences=isApproved?account?.preferences||{}:localReminders;
    const enabled=isApproved?preferences.hourlyReminders!==false:localReminders.enabled;
    if(!canTrack||isPremium||!enabled||(isApproved&&pushEnabled))return;
    const timeZone=isApproved?(preferences.timeZone||"Asia/Kolkata"):(Intl.DateTimeFormat().resolvedOptions().timeZone||"Asia/Kolkata");
    const startHour=isApproved?(preferences.reminderStartHour??9):localReminders.startHour;
    const endHour=isApproved?(preferences.reminderEndHour??21):localReminders.endHour;
    const check=()=>{
      if(document.visibilityState!=="visible")return;
      let values;
      try{
        const parts=new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());
        values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
      }catch{return;}
      const hour=Number(values.hour);const minute=Number(values.minute);
      if(minute!==0||hour<startHour||hour>=endHour)return;
      const key=values.year+"-"+values.month+"-"+values.day+"-"+String(hour).padStart(2,"0");
      try{if(localStorage.getItem(LOCAL_REMINDERS_KEY+":last")===key)return;localStorage.setItem(LOCAL_REMINDERS_KEY+":last",key);}catch{}
      notify("Hourly reset: pause, hydrate, and choose your next meaningful step.");
      if("Notification" in window&&Notification.permission==="granted"&&navigator.serviceWorker?.controller){
        navigator.serviceWorker.ready.then(reg=>reg.showNotification("LifeOS · Hourly reset",{body:"Ek minute pause lo. Next meaningful step choose karo.",icon:"/icon.svg",tag:"local-hourly-reset"})).catch(()=>{});
      }
    };
    check();const interval=window.setInterval(check,20000);return()=>window.clearInterval(interval);
  },[isApproved,account?.preferences,localReminders,pushEnabled,canTrack,isPremium]);

  useEffect(()=>{
    if(!isPremium||!canTrack)return;
    const reminders=(account?.preferences?.reminders||[]).filter(reminder=>reminder.enabled&&reminder.channels?.popup);
    if(!reminders.length)return;
    const timeZone=account?.preferences?.timeZone||"Asia/Kolkata";
    const check=()=>{
      if(document.visibilityState!=="visible")return;
      let values;
      try{
        const parts=new Intl.DateTimeFormat("en-CA",{timeZone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",weekday:"short",hourCycle:"h23"}).formatToParts(new Date());
        values=Object.fromEntries(parts.map(part=>[part.type,part.value]));
      }catch{return;}
      const weekdayMap={Sun:0,Mon:1,Tue:2,Wed:3,Thu:4,Fri:5,Sat:6};
      const now=Number(values.hour)*60+Number(values.minute);
      for(const reminder of reminders){
        const start=Number(reminder.startTime?.slice(0,2))*60+Number(reminder.startTime?.slice(3,5));
        const end=Number(reminder.endTime?.slice(0,2))*60+Number(reminder.endTime?.slice(3,5));
        const interval=Math.max(5,Number(reminder.intervalMinutes)||60);
        const localDate=values.year+"-"+values.month+"-"+values.day;
        const anchorDate=reminder.anchorDate||localDate;
        const elapsed=(dateOrdinal(localDate)-dateOrdinal(anchorDate))*1440+(now-start);
        if(!reminder.daysOfWeek?.includes(weekdayMap[values.weekday])||now<start||now>=end||elapsed<0||elapsed%interval!==0)continue;
        const key=LOCAL_REMINDERS_KEY+":popup:"+reminder.id;
        const stamp=values.year+"-"+values.month+"-"+values.day+"-"+String(values.hour).padStart(2,"0")+String(values.minute).padStart(2,"0");
        try{if(localStorage.getItem(key)===stamp)continue;localStorage.setItem(key,stamp);}catch{}
        setActiveReminder(reminder);
        break;
      }
    };
    check();const interval=window.setInterval(check,15000);return()=>window.clearInterval(interval);
  },[isPremium,canTrack,account?.preferences]);

  useEffect(()=>{
    if(auth.loading)return;
    const params=new URLSearchParams(window.location.search);
    const reminderId=params.get("reminder");
    if(!reminderId)return;
    const found=(account?.preferences?.reminders||[]).find(reminder=>reminder.id===reminderId);
    setActiveReminder(found||{
      id:reminderId,title:"LifeOS · Hourly reset",
      message:"Ek minute pause lo. Breathe karo, hydrate karo, aur apna next meaningful step choose karo.",
      contentType:"text",channels:{popup:true}
    });
    window.history.replaceState({},document.title,window.location.pathname);
  },[auth.loading,account?.preferences]);

  useEffect(()=>{
    if(account?.status!=="pending"||!auth.serverAvailable)return;
    let active=true;
    const refreshApproval=async()=>{
      try{
        const response=await apiRequest("/api/auth/me");
        if(active&&response.authenticated&&response.user){
          setAuth(previous=>({...previous,user:response.user,serverAvailable:true}));
        }
      }catch{}
    };
    const interval=window.setInterval(refreshApproval,60000);
    return()=>{active=false;window.clearInterval(interval);};
  },[account?.id,account?.status,auth.serverAvailable]);

  useEffect(()=>{
    if(!isApproved)return;
    navigator.serviceWorker?.ready.then(registration=>registration.pushManager?.getSubscription()).then(subscription=>setPushEnabled(Boolean(subscription))).catch(()=>setPushEnabled(false));
  },[isApproved]);

  useEffect(()=>{
    if(!isApproved)return;
    const handleOnline=()=>{if(navigator.onLine)syncNow();};
    const handleVisibility=()=>{if(document.visibilityState==="visible"&&navigator.onLine)syncNow();};
    window.addEventListener("online",handleOnline);
    document.addEventListener("visibilitychange",handleVisibility);
    return()=>{
      window.removeEventListener("online",handleOnline);
      document.removeEventListener("visibilitychange",handleVisibility);
    };
  },[isApproved]);

  useEffect(()=>{
    if(!isAdmin||view!=="admin")return;
    let active=true;
    const refresh=()=>{if(active)loadAdminRequests();};
    refresh();
    const interval=window.setInterval(refresh,30000);
    return()=>{active=false;window.clearInterval(interval);};
  },[isAdmin,view]);

  function notify(message){
    setToast(message);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(""),3000);
  }
  function requireTracking(){if(canTrack)return true;setUpgradeOpen(true);return false;}
  function navigate(next){if(next==="admin"&&!isAdmin)return;setView(next);setMobileMenu(false);window.scrollTo({top:0,behavior:"smooth"});}
  function updateCollection(collection,callback){setData(previous=>({...previous,[collection]:callback(previous[collection])}));}
  function addTask(text){if(!requireTracking())return;updateCollection("tasks",items=>[...items,stamp({id:uid(),text:text.trim(),date:TODAY(),done:false})]);notify("Action added.");}
  function toggleTask(id){if(!requireTracking())return;updateCollection("tasks",items=>items.map(item=>item.id===id?stamp({...item,done:!item.done}):item));}
  function deleteTask(id){if(!requireTracking())return;updateCollection("tasks",items=>items.map(item=>item.id===id?{...item,updatedAt:Date.now(),deletedAt:Date.now()}:item));}
  function saveGoal(form){if(!requireTracking())return;
    const id=form.id||uid();
    updateCollection("goals",items=>{
      const existing=items.find(item=>item.id===id);
      const next=stamp({...form,id,progress:existing?.progress||0,done:(existing?.progress||0)>=100});
      return existing?items.map(item=>item.id===id?next:item):[next,...items];
    });
    setGoalModal(null);notify(form.id?"Goal updated.":"Goal saved.");
  }
  function progressGoal(id){if(!requireTracking())return;
    updateCollection("goals",items=>items.map(item=>{
      if(item.id!==id)return item;const progress=Math.min(100,(Number(item.progress)||0)+10);
      return stamp({...item,progress,done:progress>=100});
    }));
    notify("Progress updated.");
  }
  function deleteGoal(id){if(!requireTracking())return;if(!window.confirm("Delete this goal?"))return;updateCollection("goals",items=>items.map(item=>item.id===id?{...item,updatedAt:Date.now(),deletedAt:Date.now()}:item));}
  function addHabit(name){if(!requireTracking())return;updateCollection("habits",items=>[...items,stamp({id:uid(),name:name.trim(),completedOn:""})]);notify("Habit added.");}
  function toggleHabit(id){if(!requireTracking())return;updateCollection("habits",items=>items.map(item=>item.id===id?stamp({...item,completedOn:item.completedOn===TODAY()?"":TODAY()}):item));}
  function deleteHabit(id){if(!requireTracking())return;updateCollection("habits",items=>items.map(item=>item.id===id?{...item,updatedAt:Date.now(),deletedAt:Date.now()}:item));}
  function saveNote(note){if(!requireTracking())return;updateCollection("notes",items=>[stamp({...note,id:uid()}),...items]);setNoteModal(false);notify("Note saved.");}
  function deleteNote(id){if(!requireTracking())return;if(!window.confirm("Delete this note?"))return;updateCollection("notes",items=>items.map(item=>item.id===id?{...item,updatedAt:Date.now(),deletedAt:Date.now()}:item));}
  function startChallenge(){if(!requireTracking())return;
    if(data.challenge.startedAt&&!window.confirm("Start a fresh 35-day journey? Your previous workspace check-ins will be replaced."))return;
    setData(previous=>({...previous,challenge:{startedAt:TODAY(),checkedDays:[],updatedAt:Date.now()}}));notify("Your 35-day journey has started. Day 1 begins now.");
  }
  function checkinChallenge(){if(!requireTracking())return;
    setData(previous=>({...previous,challenge:{...previous.challenge,checkedDays:[...new Set([...(previous.challenge.checkedDays||[]),TODAY()])],updatedAt:Date.now()}}));
    notify("You showed up today. That counts.");
  }

  async function handleAuthSuccess(user){
    const key=accountStorageKey(user);
    const accountData=loadWorkspace(key);
    const guestData=loadWorkspace(GUEST_DATA_KEY);
    const shouldMergeGuest=hasWorkspaceActivity(guestData)&&window.confirm(
      "This browser has guest-mode activity. Add it to " + user.publicId + "? Choose Cancel to keep it separate."
    );
    const nextData=shouldMergeGuest?mergeLocalWorkspaces(accountData,guestData):accountData;
    localStorage.setItem(key,JSON.stringify(nextData));
    if(shouldMergeGuest)localStorage.setItem(GUEST_DATA_KEY,JSON.stringify(normalizeWorkspace(EMPTY)));
    setLocalStorageKey(key);
    setData(nextData);
    setAuth({loading:false,serverAvailable:true,user});
    setAccountOpen(false);
    notify(user.status==="approved"?"Welcome back. Preparing your private cloud sync.":"ID request sent. Your local workspace is ready while you wait.");
  }
  async function refreshAccount(){
    try{const response=await apiRequest("/api/auth/me");setAuth(previous=>({...previous,serverAvailable:true,user:response.user||null}));notify(response.user?.status==="approved"?"Your ID is approved. Sync is now enabled.":"Account status refreshed.");}
    catch(error){notify(error.message);}
  }
  async function logout(){
    // Detach this device's push endpoint from the current account before ending its session.
    if(pushEnabled){try{await disablePush();}catch{}}
    try{await apiRequest("/api/auth/logout",{method:"POST"});}catch{}
    syncReady.current=false;setLocalStorageKey(GUEST_DATA_KEY);setData(loadWorkspace(GUEST_DATA_KEY));setAuth({loading:false,serverAvailable:true,user:null});setPushEnabled(false);setSyncStatus("local");setAccountOpen(false);notify("Signed out. Account data remains separate; guest activity stays on this device.");
  }
  async function loadAdminRequests(){
    setAdminLoading(true);setAdminError("");
    try{
      const [requestsResponse,accountsResponse]=await Promise.all([
        apiRequest("/api/admin/requests"),
        apiRequest("/api/admin/accounts?status=approved")
      ]);
      setAdminRequests(requestsResponse.requests||[]);
      setAdminAccounts(accountsResponse.accounts||[]);
    }catch(error){setAdminError(error.message);}
    finally{setAdminLoading(false);}
  }
  async function decideRequest(userId,decision){
    const label=decision==="approved"?"approve":"reject";
    if(!window.confirm("Are you sure you want to "+label+" this LifeOS ID?"))return;
    try{
      await apiRequest("/api/admin/requests/"+encodeURIComponent(userId)+"/decision",{method:"POST",body:{decision}});
      notify("ID "+label+"d successfully.");await loadAdminRequests();
    }catch(error){notify(error.message);}
  }
  async function changeAccountPlan(user,plan,durationDays=30){
    const label=plan==="premium"
      ? "activate / extend Premium for "+durationDays+" days on"
      : "cancel Premium immediately for";
    if(!window.confirm("Are you sure you want to "+label+" "+user.publicId+"? Verify payment before granting paid access."))return;
    try{
      const body=plan==="premium"?{plan,durationDays}:{plan};
      const response=await apiRequest("/api/admin/accounts/"+encodeURIComponent(user.id)+"/subscription",{method:"PATCH",body});
      notify(response.message||"Account subscription updated.");
      await loadAdminRequests();
    }catch(error){notify(error.message);}
  }
  async function syncNow(){
    if(!isApproved){notify("Cloud sync starts after admin approval.");return;}
    if(!canTrack){setUpgradeOpen(true);return;}
    setSyncStatus("syncing");
    try{const response=await apiRequest("/api/workspace/sync",{method:"POST",body:{data:dataRef.current}});syncReady.current=true;const merged=normalizeWorkspace(response.data);if(JSON.stringify(merged)!==JSON.stringify(dataRef.current))setData(merged);setSyncStatus("synced");setLastSync(new Date());notify("Your workspace is synced.");}
    catch(error){setSyncStatus(error.status===0?"offline":"error");notify(error.message);}
  }
  async function savePremiumReminders(reminders){
    if(!isPremium){setUpgradeOpen(true);throw new Error("Premium is required for custom reminders.");}
    try{
      const response=await apiRequest("/api/auth/reminders",{method:"PUT",body:{reminders}});
      setAuth(previous=>({...previous,user:{...previous.user,preferences:{...previous.user?.preferences,reminders:response.reminders||[]}}}));
      notify("Your custom reminders are saved.");
    }catch(error){
      if(error.code==="PREMIUM_REQUIRED")setUpgradeOpen(true);
      throw error;
    }
  }
  async function updatePreferences(patch){
    try{
      const response=await apiRequest("/api/auth/preferences",{method:"PATCH",body:patch});
      setAuth(previous=>({...previous,user:{...previous.user,preferences:response.preferences}}));
      notify("Reminder settings saved.");
    }catch(error){notify(error.message);}
  }
  async function enableLocalNotifications(){
    if(!("Notification" in window)){notify("This browser does not support notifications.");return;}
    const isStandalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
    if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&!isStandalone){notify("On iPhone, first add LifeOS to the Home Screen, then allow notifications.");return;}
    const permission=await Notification.requestPermission();
    if(permission==="granted")notify("Device alerts are allowed. Keep LifeOS open for local hourly nudges until your ID is approved.");
    else notify("Notification permission was not granted.");
  }
  async function enablePush(){
    if(!isApproved){notify("Background notifications unlock after your ID is approved.");return;}
    const isStandalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
    if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&!isStandalone){notify("First add LifeOS to your iPhone Home Screen, then enable notifications.");return;}
    if(!("Notification" in window)||!("serviceWorker" in navigator)){notify("This browser does not support push notifications.");return;}
    const permission=await Notification.requestPermission();
    if(permission!=="granted"){notify("Notification permission was not granted.");return;}
    try{
      const keyResponse=await apiRequest("/api/push/public-key");
      const registration=await navigator.serviceWorker.ready;
      const subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(keyResponse.publicKey)});
      await apiRequest("/api/push/subscribe",{method:"POST",body:{subscription:subscription.toJSON()}});
      setPushEnabled(true);notify("Hourly push reminders enabled on this device.");
    }catch(error){notify(error.message);}
  }
  async function disablePush(){
    try{
      const registration=await navigator.serviceWorker.ready;const subscription=await registration.pushManager.getSubscription();
      if(subscription){await apiRequest("/api/push/unsubscribe",{method:"POST",body:{endpoint:subscription.endpoint}});await subscription.unsubscribe();}
      setPushEnabled(false);notify("Push reminders disabled on this device.");
    }catch(error){notify(error.message);}
  }
  async function installApp(){notify("On iPhone: open in Safari → Share → Add to Home Screen. Then open LifeOS from the new icon.");}
  function exportBackup(){
    const payload={app:"LifeOS",version:3,exportedAt:new Date().toISOString(),data};
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}));
    const anchor=document.createElement("a");anchor.href=url;anchor.download="lifeos-backup-"+TODAY()+".json";anchor.click();URL.revokeObjectURL(url);notify("Backup downloaded.");
  }
  function importBackup(event){if(!requireTracking()){event.target.value="";return;}
    const file=event.target.files?.[0];if(!file)return;
    const reader=new FileReader();
    reader.onload=()=>{
      try{const parsed=JSON.parse(reader.result);const restored=normalizeWorkspace(parsed.data||parsed);if(!window.confirm("Importing will merge this backup into your local workspace on next sync. Continue?"))return;setData(previous=>({
        goals:mergeByNewest(previous.goals,restored.goals),tasks:mergeByNewest(previous.tasks,restored.tasks),habits:mergeByNewest(previous.habits,restored.habits),notes:mergeByNewest(previous.notes,restored.notes),
        challenge:restored.challenge.updatedAt>=previous.challenge.updatedAt?restored.challenge:previous.challenge
      }));notify("Backup imported locally.");}
      catch{notify("That file is not a valid LifeOS backup.");}
      finally{event.target.value="";}
    };
    reader.readAsText(file);
  }
  function clearLocalData(){
    if(!window.confirm("Clear all locally stored LifeOS activity from this browser? This does not delete the cloud account."))return;
    setData({...EMPTY});notify("Local workspace cleared.");
  }

  const renderedGoals=visible(data.goals);
  const renderedTasks=visible(data.tasks).filter(task=>task.date===TODAY());
  const renderedHabits=visible(data.habits);
  const renderedNotes=visible(data.notes);

  return <div className="min-h-screen bg-[#f4f7f1] text-stone-900 dark:bg-[#172019] dark:text-stone-100">
    <Sidebar view={view} account={account} onNavigate={navigate} onAccount={()=>setAccountOpen(true)} />
    <div className="min-h-screen lg:pl-[252px]">
      <Topbar view={view} account={account} syncStatus={syncStatus} onAccount={()=>setAccountOpen(true)} theme={theme} onTheme={()=>setTheme(current=>current==="dark"?"light":"dark")} onMenu={()=>setMobileMenu(value=>!value)} />
      {mobileMenu&&<div className="fixed inset-0 z-40 bg-[#101710]/45 lg:hidden" onClick={()=>setMobileMenu(false)}><aside className="h-full w-[min(82vw,290px)] bg-white p-5 dark:bg-[#1c281f]" onClick={event=>event.stopPropagation()}><div className="mb-7 flex items-center justify-between"><strong className="text-lg font-extrabold">LifeOS</strong><button onClick={()=>setMobileMenu(false)} aria-label="Close menu"><X size={18}/></button></div>{[...MAIN_NAV,...(isAdmin?[{id:"admin",label:"Admin requests",icon:Users}]:[])].map(({id,label,icon:Icon})=><button key={id} onClick={()=>navigate(id)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-bold text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-[#29392c]"><Icon size={17}/>{label}</button>)}<button onClick={()=>{setMobileMenu(false);setAccountOpen(true);}} className="mt-4 flex w-full items-center gap-3 border-t border-stone-100 px-3 pt-4 text-left text-xs font-bold dark:border-[#344137]"><UserRound size={17}/> Account / LifeOS ID</button></aside></div>}
      <main className="mx-auto max-w-[1320px] px-4 pb-28 pt-7 sm:px-7 sm:pt-9 lg:px-10 lg:pb-12">
        {account?.status==="pending"&&<div className="mb-5 flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900/60 dark:bg-amber-950/30 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-2.5"><Clock3 size={15} className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-300"/><p className="text-[11px] leading-5 text-amber-800 dark:text-amber-200"><strong>ID {account.publicId} is awaiting admin approval.</strong> Your work is saving locally; cloud sync activates after approval.</p></div><button onClick={refreshAccount} className="self-start text-[10px] font-extrabold text-amber-800 underline dark:text-amber-200">Check status</button></div>}
        {!isPremium&&canTrack&&<div className="mb-5 flex flex-col gap-2 rounded-2xl border border-[#d8e5ce] bg-[#f0f6e9] px-4 py-3 dark:border-[#4a6244] dark:bg-[#29392b] sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-2.5"><Sparkles size={15} className="mt-0.5 shrink-0 text-[#5e805c] dark:text-[#bdd3b4]"/><p className="text-[11px] leading-5 text-[#405d42] dark:text-[#d4e2ce]"><strong>{trialDaysLeft} days left in your free 5-day trial.</strong> Your progress stays saved. Premium keeps tracking active and unlocks custom alerts.</p></div><button onClick={()=>setUpgradeOpen(true)} className="self-start text-[10px] font-extrabold text-[#426b4b] underline dark:text-[#c8dfbf]">Explore Premium</button></div>}
        {account?.status==="rejected"&&<div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[11px] text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">Your LifeOS ID request was declined. Your local workspace is still available on this device.</div>}
        {!canTrack&&<div className="mb-5 flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-900/50 dark:bg-rose-950/30 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-[11px] font-extrabold text-rose-800 dark:text-rose-200">Your free 5-day tracking period has ended.</p><p className="mt-1 text-[10px] text-rose-700 dark:text-rose-300">Your saved data is still viewable and exportable. Upgrade to continue editing and syncing.</p></div><Button variant="primary" onClick={()=>setUpgradeOpen(true)}><Sparkles size={13}/> Explore Premium</Button></div>}
        {!auth.serverAvailable&&<div className="mb-5 flex items-center gap-2 rounded-xl border border-stone-200 bg-white/70 px-3 py-2.5 text-[10px] text-stone-500 dark:border-[#344137] dark:bg-[#1d2a20] dark:text-stone-400"><CloudOff size={13}/> Offline / server unavailable · Local saving is active.</div>}
        {view==="home"&&<Dashboard data={data} onNavigate={navigate} onStartChallenge={startChallenge} onCheckin={checkinChallenge} onAddGoal={()=>setGoalModal({})} onAddTask={addTask} onToggleTask={toggleTask} onDeleteTask={deleteTask}/>}
        {view==="goals"&&<GoalsPage goals={renderedGoals} onCreate={()=>setGoalModal({})} onEdit={goal=>setGoalModal({...goal})} onDelete={deleteGoal} onProgress={progressGoal}/>}
        {view==="today"&&<TodayPage tasks={renderedTasks} habits={renderedHabits} onAddTask={addTask} onToggleTask={toggleTask} onDeleteTask={deleteTask} onAddHabit={addHabit} onToggleHabit={toggleHabit} onDeleteHabit={deleteHabit}/>}
        {view==="notes"&&<NotesPage notes={renderedNotes} onCreate={()=>setNoteModal(true)} onDelete={deleteNote}/>}
        {view==="settings"&&<SettingsPage account={account} theme={theme} onTheme={setTheme} localReminders={localReminders} onLocalReminders={setLocalReminders} onEnablePush={enablePush} onEnableLocalNotifications={enableLocalNotifications} onDisablePush={disablePush} pushEnabled={pushEnabled} onSync={syncNow} syncStatus={syncStatus} lastSync={lastSync} onInstall={installApp} onLogout={logout} onRefreshAccount={refreshAccount} onUpdatePreferences={updatePreferences} onExport={exportBackup} onImport={()=>document.getElementById("lifeos-import")?.click()} onClear={clearLocalData} isPremium={isPremium} canTrack={canTrack} trialDaysLeft={trialDaysLeft} onUpgrade={()=>setUpgradeOpen(true)} onSaveReminders={savePremiumReminders}/>}
        {view==="admin"&&isAdmin&&<AdminPage requests={adminRequests} accounts={adminAccounts} loading={adminLoading} error={adminError} onRefresh={loadAdminRequests} onDecision={decideRequest} onPlanChange={changeAccountPlan}/>}
        {view==="admin"&&!isAdmin&&<EmptyState icon={ShieldCheck} title="Admin access only" detail="This section is available only to the single configured LifeOS administrator."/>}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200/70 pt-4 text-[9px] text-stone-400 dark:border-[#303b31]"><span>LifeOS · One day at a time</span><span>{isApproved?"Private cloud account":"Local-first workspace"} · Your data, your pace</span></div>
      </main>
    </div>
    <MobileNav view={view} account={account} onNavigate={next=>{if(next==="admin"&&isAdmin){navigate("admin");return;}navigate(next);}} />
    {accountOpen&&<AccountDialog account={account} serverAvailable={auth.serverAvailable} syncStatus={syncStatus} onClose={()=>setAccountOpen(false)} onSuccess={handleAuthSuccess} onLogout={logout} onRefresh={refreshAccount}/>}
    {goalModal&&<GoalDialog key={goalModal.id||"new-goal"} initial={goalModal.id?goalModal:null} onSave={saveGoal} onClose={()=>setGoalModal(null)}/>}
    {noteModal&&<NoteDialog onSave={saveNote} onClose={()=>setNoteModal(false)}/>}
    {upgradeOpen&&<PremiumUpgradeModal onClose={()=>setUpgradeOpen(false)}/>}
    {activeReminder&&<ReminderPopup reminder={activeReminder} onClose={()=>setActiveReminder(null)}/>}
    <input type="file" accept="application/json,.json" className="hidden" id="lifeos-import" onChange={importBackup}/>
    {toast&&<div role="status" aria-live="polite" className="safe-bottom fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-stone-900 px-4 py-3 text-[11px] font-semibold text-white shadow-xl dark:bg-stone-100 dark:text-stone-900 lg:bottom-6">{toast}</div>}
  </div>;
}

function mergeByNewest(current, incoming) {
  const map = new Map(current.map(item=>[item.id,item]));
  for (const item of incoming) {
    const existing = map.get(item.id);
    if (!existing || (Number(item.updatedAt)||0) >= (Number(existing.updatedAt)||0)) map.set(item.id,item);
  }
  return [...map.values()];
}