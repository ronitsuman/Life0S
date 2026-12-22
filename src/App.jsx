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
import Mission365 from "./pages/Mission365.jsx";
import { createChallenge, getChallengeStats, mergeChallengeProgress, recordDailyCheckin } from "./utils/challenge.js";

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
    challenge: mergeChallengeProgress(base.challenge, incoming.challenge)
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
    primary: "bg-gradient-to-r from-[#244b34] via-[#315f40] to-[#42764d] text-white shadow-[0_8px_20px_rgba(39,91,53,.18)] hover:-translate-y-0.5 hover:shadow-[0_12px_26px_rgba(39,91,53,.22)] dark:from-[#a6cc91] dark:to-[#d0e78d] dark:text-[#17251a] dark:hover:from-[#b9d9a6] dark:hover:to-[#e0f09f]",
    secondary: "border border-[#e1e9df] bg-white text-[#405746] shadow-sm hover:-translate-y-0.5 hover:border-[#bfd2b9] hover:shadow-md dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-200 dark:hover:bg-[#2a392d]",
    ghost: "text-stone-500 hover:bg-stone-100 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-[#2a392d] dark:hover:text-stone-100",
    danger: "border border-rose-100 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/30 dark:bg-rose-950/50 dark:text-rose-300"
  };
  return <button className={"inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xs font-extrabold transition-all duration-200 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0 " + styles[variant] + " " + className} {...props}>{children}</button>;
}
function Heading({ eyebrow, title, description, action }) {
  return <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
    <div>
      <p className="mb-2 inline-flex rounded-full bg-[#eaf3e5] px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[.18em] text-[#5e805c] dark:bg-[#2b3d2e] dark:text-[#b9d1b1]">{eyebrow}</p>
      <h1 className="text-[30px] font-black leading-[1.08] tracking-[-.055em] text-[#1e3023] dark:text-stone-50 sm:text-[38px]">{title}</h1>
      <p className="mt-2 max-w-xl text-xs leading-6 text-stone-500 dark:text-stone-400 sm:text-sm">{description}</p>
    </div>
    {action}
  </div>;
}
function Progress({ value = 0, className = "" }) {
  const safe = Math.max(0, Math.min(100, Number(value) || 0));
  return <div className={"h-2 overflow-hidden rounded-full bg-[#eaf0e7] dark:bg-[#344137] " + className}><div className="h-full rounded-full bg-gradient-to-r from-[#376748] via-[#83ac55] to-[#c6e66c] shadow-[0_0_12px_rgba(132,174,83,.18)] transition-all duration-700" style={{ width: safe + "%" }} /></div>;
}
function Panel({ children, className = "" }) {
  return <section className={"rounded-[25px] border border-white/90 bg-white/95 p-4 shadow-[0_16px_45px_rgba(27,51,32,.055)] ring-1 ring-[#e8eee6]/80 backdrop-blur-xl dark:border-[#344137] dark:bg-[#1d2a20]/95 dark:ring-0 sm:p-5 " + className}>{children}</section>;
}
function EmptyState({ icon: Icon = Sparkles, title, detail, action }) {
  return <div className="flex min-h-44 flex-col items-center justify-center rounded-[22px] border border-dashed border-[#dce7d8] bg-gradient-to-br from-[#fafcf8] to-[#f2f7ef] px-5 py-8 text-center dark:border-[#3b4a3d] dark:from-[#1c2a1f] dark:to-[#17221a]">
    <span className="mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-[#e4f0dc] to-[#d3e8c6] text-[#4b7952] shadow-sm dark:from-[#2c3d2e] dark:to-[#344d37] dark:text-[#c1dab8]"><Icon size={20} /></span>
    <h3 className="text-sm font-extrabold text-[#293b2d] dark:text-stone-100">{title}</h3>
    <p className="mt-1 max-w-xs text-[11px] leading-5 text-stone-500 dark:text-stone-400">{detail}</p>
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
  const labels = { home: "Overview", goals: "My goals", today: "Daily actions", notes: "Notes", settings: "Settings", admin: "Admin control" };
  return <header className="safe-top sticky top-0 z-30 flex h-[72px] items-center justify-between border-b border-[#e5ebe5]/80 bg-white/85 px-4 shadow-[0_5px_25px_rgba(24,45,30,.035)] backdrop-blur-2xl dark:border-[#303b31] dark:bg-[#172019]/90 sm:px-7 lg:px-10">
    <div className="flex min-w-0 items-center gap-3">
      <button onClick={onMenu} className="grid h-10 w-10 place-items-center rounded-2xl border border-[#e4ebe3] bg-white text-stone-600 shadow-sm dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-200 lg:hidden" aria-label="Open menu"><Menu size={18} /></button>
      <div className="min-w-0">
        <p className="hidden text-[9px] font-extrabold uppercase tracking-[.2em] text-[#8b9a8a] sm:block">LIFEOS WORKSPACE</p>
        <strong className="block truncate text-sm font-extrabold tracking-tight text-[#1f3024] dark:text-stone-100">{labels[view] || "Overview"}</strong>
      </div>
    </div>
    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
      <div className="hidden sm:block">
        {syncStatus === "synced" ? <StatusPill kind="cloud"><Cloud size={11} /> Synced</StatusPill> :
          syncStatus === "syncing" ? <StatusPill kind="pending"><RefreshCw size={11} className="animate-spin" /> Syncing</StatusPill> :
          syncStatus === "read-only" ? <StatusPill kind="danger"><LockKeyhole size={11}/> View only</StatusPill> :
          account?.status === "pending" ? <StatusPill kind="pending"><Clock3 size={11} /> Awaiting approval</StatusPill> :
          <StatusPill kind="local"><CloudOff size={11} /> Local mode</StatusPill>}
      </div>
      <button onClick={onTheme} className="grid h-10 w-10 place-items-center rounded-2xl border border-[#e4ebe3] bg-white text-stone-600 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-200" aria-label="Toggle theme">{theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}</button>
      <button onClick={onAccount} className="flex h-10 items-center gap-2 rounded-2xl border border-[#e4ebe3] bg-white px-2.5 text-[10px] font-bold text-stone-600 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-[#39483b] dark:bg-[#202c22] dark:text-stone-200 sm:px-3">
        <span className="grid h-7 w-7 place-items-center rounded-xl bg-gradient-to-br from-[#d7f36b] to-[#a9d99a] text-[10px] font-black text-[#253c2c]">{account?.role === "admin" ? "A" : account?.name?.slice(0, 1)?.toUpperCase() || "Y"}</span>
        <span className="hidden max-w-24 truncate sm:inline">{account?.publicId || "Connect ID"}</span><ChevronDown size={12} />
      </button>
    </div>
  </header>;
}

function Sidebar({ view, account, onNavigate, onAccount }) {
  const items = [...MAIN_NAV, ...(account?.role === "admin" ? [{ id: "mission365", label: "Mission 365", icon: Award }, { id: "admin", label: "Admin control", icon: ShieldCheck }] : [])];
  return <aside className="fixed inset-y-0 left-0 z-20 hidden w-[264px] flex-col border-r border-[#243b2d] bg-[#14251c] px-5 py-7 text-white shadow-[12px_0_40px_rgba(18,37,26,.08)] lg:flex">
    <button onClick={() => onNavigate("home")} className="mb-10 flex items-center gap-3 px-2 text-left">
      <span className="grid h-11 w-11 place-items-center rounded-[16px] bg-gradient-to-br from-[#d7f36b] to-[#9bcf8b] text-xl font-black text-[#203b2a] shadow-[0_8px_24px_rgba(180,218,117,.22)]">L</span>
      <span><strong className="block text-xl font-black tracking-tight text-white">LifeOS<span className="text-[#d7f36b]">.</span></strong><small className="mt-0.5 block text-[8px] font-bold tracking-[.2em] text-[#8da391]">YOUR PERSONAL SPACE</small></span>
    </button>
    <p className="mb-3 px-3 text-[9px] font-extrabold tracking-[.2em] text-[#829887]">WORKSPACE</p>
    <nav className="space-y-1.5">
      {items.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => onNavigate(id)} className={"group flex w-full items-center gap-3 rounded-2xl border px-3.5 py-3.5 text-left text-[12px] font-bold transition-all duration-200 " + (view === id ? "border-white/10 bg-white/[.11] text-[#d7f36b] shadow-[inset_3px_0_0_#d7f36b,0_8px_20px_rgba(0,0,0,.08)]" : "border-transparent text-[#a9b9ac] hover:border-white/5 hover:bg-white/[.06] hover:text-white")}>
        <Icon size={17} strokeWidth={2} className={view===id?"text-[#d7f36b]":"text-[#78917e] group-hover:text-white"}/><span>{label}</span>
        {id === "goals" && <span className="ml-auto rounded-full bg-white/10 px-2 py-0.5 text-[9px] text-[#b7c8b9]">{account?.status === "approved" ? "∞" : ""}</span>}
      </button>)}
    </nav>
    <div className="mt-auto">
      <div className="relative mb-5 overflow-hidden rounded-[22px] border border-white/10 bg-gradient-to-br from-[#244b35] to-[#1b3326] p-4 shadow-lg">
        <div className="pointer-events-none absolute -right-5 -top-7 h-24 w-24 rounded-full bg-[#d7f36b]/10 blur-2xl"/>
        <Sparkles size={18} className="mb-3 text-[#d7f36b]" />
        <p className="relative text-[12px] font-bold leading-5 text-[#edf5e9]">You don't need a perfect day. Just a meaningful next step.</p>
        <p className="mt-3 text-[8px] font-extrabold tracking-[.18em] text-[#b9d17e]">35 CHECK-INS. ONE DAY AT A TIME.</p>
      </div>
      <button onClick={onAccount} className="flex w-full items-center gap-3 border-t border-white/10 px-2 pt-4 text-left">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-[#d7f36b] to-[#a9d99a] text-xs font-black text-[#203b2a]">{account?.role === "admin" ? "A" : account?.name?.slice(0, 1)?.toUpperCase() || "Y"}</span>
        <span className="min-w-0 flex-1"><strong className="block truncate text-[11px] text-white">{account?.name || "Local workspace"}</strong><small className="mt-0.5 block truncate text-[9px] text-[#8da391]">{account?.publicId || "No account connected"}</small></span>
        <ChevronRight size={14} className="text-[#829887]" />
      </button>
    </div>
  </aside>;
}

function MobileNav({ view, account, onNavigate }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const primaryItems = MAIN_NAV.filter(item => item.id !== "settings");
  const moreItems = [
    { id: "settings", label: "Settings & notifications", icon: Bell },
    ...(account?.role === "admin" ? [
      { id: "mission365", label: "Mission 365", icon: Award },
      { id: "admin", label: "Admin control", icon: ShieldCheck }
    ] : [])
  ];
  const moreActive = moreItems.some(item => item.id === view);

  function openView(id) {
    setMoreOpen(false);
    onNavigate(id);
  }

  return <nav aria-label="Main navigation" className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white/95 px-1.5 pt-2 backdrop-blur-xl dark:border-[#303b31] dark:bg-[#1c281f]/95 lg:hidden">
    {primaryItems.map(({ id, short, icon: Icon }) => <button key={id} onClick={() => openView(id)} aria-current={view === id ? "page" : undefined} className={"flex min-w-0 w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-xl px-0 py-1.5 text-[clamp(9px,2.6vw,11px)] font-bold leading-none " + (view === id ? "text-[#426b4b] dark:text-[#b9d3b0]" : "text-stone-400")}>
      <Icon className="shrink-0" size={19} strokeWidth={view === id ? 2.4 : 1.7} />
      <span className="block max-w-full truncate whitespace-nowrap">{short}</span>
    </button>)}
    <button type="button" onClick={() => setMoreOpen(value => !value)} aria-expanded={moreOpen} aria-haspopup="menu" aria-current={moreActive ? "page" : undefined} className={"flex min-w-0 w-full flex-col items-center justify-center gap-1 rounded-xl px-0 py-1.5 text-[clamp(9px,2.6vw,11px)] font-bold leading-none " + (moreActive || moreOpen ? "text-[#426b4b] dark:text-[#b9d3b0]" : "text-stone-400")}>
      <Menu className="shrink-0" size={19} strokeWidth={moreActive || moreOpen ? 2.4 : 1.7} />
      <span>More</span>
    </button>
    {moreOpen && <div role="menu" aria-label="More navigation" className="absolute bottom-full right-2 mb-2 w-[min(260px,calc(100vw-16px))] overflow-hidden rounded-2xl border border-stone-200 bg-white p-2 shadow-[0_16px_45px_rgba(20,40,25,.18)] dark:border-[#39483b] dark:bg-[#202c22]">
      {moreItems.map(({ id, label, icon: Icon }) => <button key={id} role="menuitem" onClick={() => openView(id)} className={"flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-bold transition " + (view === id ? "bg-[#edf4e9] text-[#315b3b] dark:bg-[#304332] dark:text-[#d4e8ca]" : "text-stone-600 hover:bg-stone-50 dark:text-stone-200 dark:hover:bg-[#2a392d]")}>
        <Icon size={17} className="shrink-0" />
        <span>{label}</span>
      </button>)}
    </div>}
  </nav>;
}
function ChallengeCard({ challenge, onStart, onCheckin }) {
  const today = TODAY();
  const stats = getChallengeStats(challenge, today);
  const isStarted = stats.started;
  const weekTheme = WEEK_THEMES[stats.week];

  return <section className="relative mb-6 overflow-hidden rounded-[30px] bg-[linear-gradient(118deg,#10291e_0%,#194d36_52%,#24624b_100%)] p-5 text-white shadow-[0_24px_65px_rgba(23,72,46,.2)] sm:p-7 lg:p-8">
    <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full border border-white/10 shadow-[0_0_0_35px_rgba(255,255,255,.025),0_0_0_75px_rgba(255,255,255,.02)]"/>
    <div className="pointer-events-none absolute -bottom-32 left-[38%] h-72 w-72 rounded-full bg-[#b8e968]/10 blur-[90px]"/>
    <div className="relative z-10 grid gap-7 lg:grid-cols-[1fr_330px] lg:items-center">
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d7f36b]/25 bg-[#d7f36b]/10 px-3 py-1.5 text-[9px] font-extrabold tracking-[.15em] text-[#e1f79b]"><Sparkles size={11}/> 35 CHECK-IN CHALLENGE</span>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#c4d9c9]"><Flame size={13} className="text-[#d7f36b]"/> Progress, not perfection</span>
        </div>
        <h2 className="max-w-xl text-[27px] font-black leading-[1.12] tracking-[-.045em] sm:text-[34px] lg:text-[39px]">{stats.finished ? "You kept 35 promises to yourself." : "Small promises. Big personal progress."}</h2>
        <p className="mt-3 max-w-xl text-[12px] leading-6 text-[#d0e1d4] sm:text-sm">{!isStarted
          ? "Start a 35-check-in journey. Show up once a day, and build consistency at your own pace."
          : stats.todayChecked
            ? "Today's check-in is complete. Your next one is Check-in " + stats.day + ". " + weekTheme + "."
            : "Check-in " + stats.day + " is ready. " + weekTheme + ". Missed days do not erase your completed check-ins."}</p>

        <div className="mt-6 grid max-w-[420px] grid-cols-2 gap-3">
          <div className="rounded-2xl border border-white/10 bg-white/[.07] p-3.5 backdrop-blur">
            <p className="text-[9px] font-bold uppercase tracking-[.13em] text-[#a9c6b1]">Completed</p>
            <p className="mt-1 text-2xl font-black tracking-tight text-white">{stats.done}<span className="ml-1 text-xs font-bold text-[#b9d0bf]">/ 35</span></p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[.07] p-3.5 backdrop-blur">
            <p className="text-[9px] font-bold uppercase tracking-[.13em] text-[#a9c6b1]">Remaining</p>
            <p className="mt-1 text-2xl font-black tracking-tight text-white">{Math.max(0,35-stats.done)}<span className="ml-1 text-xs font-bold text-[#b9d0bf]">check-ins</span></p>
          </div>
        </div>
        <div className="mt-5 max-w-[420px]">
          <div className="mb-2 flex items-center justify-between text-[10px]"><span className="font-semibold text-[#c4d9c9]">Your journey progress</span><strong className="text-[#e4f7b2]">{stats.percent}%</strong></div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-gradient-to-r from-[#d7f36b] to-[#a8e5a0] shadow-[0_0_15px_rgba(215,243,107,.45)] transition-all duration-700" style={{width:stats.percent+"%"}}/></div>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-[26px] border border-white/15 bg-white/[.09] p-5 shadow-[0_15px_45px_rgba(0,0,0,.12)] backdrop-blur-xl sm:p-6">
        <div className="mb-5 flex items-center justify-between">
          <div><p className="text-[9px] font-extrabold tracking-[.18em] text-[#b8d0bf]">YOUR DAILY PROMISE</p><p className="mt-1 text-sm font-extrabold text-white">{stats.finished?"Challenge completed":!isStarted?"Ready when you are":stats.todayChecked?"You showed up today":"One check-in at a time"}</p></div>
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#d7f36b]/15 text-[#d7f36b]"><CalendarDays size={19}/></span>
        </div>
        <div className="flex items-center gap-5">
          <div className="grid h-[116px] w-[116px] shrink-0 place-items-center rounded-full p-[8px] shadow-[0_0_35px_rgba(215,243,107,.08)]" style={{background:"conic-gradient(#d7f36b "+stats.percent+"%, rgba(255,255,255,.13) 0)"}}>
            <div className="flex h-full w-full flex-col items-center justify-center rounded-full bg-[#173d2c]">
              <strong className="text-[30px] font-black leading-none text-white">{stats.done}</strong>
              <span className="mt-1 text-[8px] font-extrabold tracking-[.16em] text-[#b5cdb9]">OF 35 DONE</span>
            </div>
          </div>
          <div className="min-w-0">
            {stats.finished
              ? <><p className="text-lg font-black leading-tight text-white">35 promises kept.</p><p className="mt-1 text-[10px] leading-5 text-[#c6d9ca]">You've completed this journey.</p></>
              : !isStarted
                ? <><p className="text-lg font-black leading-tight text-white">Start your reset.</p><p className="mt-1 text-[10px] leading-5 text-[#c6d9ca]">Your first check-in starts today.</p></>
                : stats.todayChecked
                  ? <><p className="text-lg font-black leading-tight text-white">Nice work.</p><p className="mt-1 text-[10px] leading-5 text-[#c6d9ca]">Next: Check-in {stats.day}. Come back tomorrow.</p></>
                  : <><p className="text-lg font-black leading-tight text-white">Check-in {stats.day}</p><p className="mt-1 text-[10px] leading-5 text-[#c6d9ca]">A small win is still a win.</p></>}
          </div>
        </div>
        <div className="mt-5">
          {stats.finished
            ? <Button variant="primary" onClick={onStart} className="w-full !rounded-2xl !bg-[#d7f36b] !text-[#203b2a] shadow-[0_8px_25px_rgba(215,243,107,.18)] hover:!bg-[#e5f995]"><RefreshCw size={14}/> Start a new 35-check-in reset</Button>
            : !isStarted
              ? <Button variant="primary" onClick={onStart} className="w-full !rounded-2xl !bg-[#d7f36b] !text-[#203b2a] shadow-[0_8px_25px_rgba(215,243,107,.18)] hover:!bg-[#e5f995]"><Zap size={14}/> Start my challenge</Button>
              : <Button variant="primary" onClick={onCheckin} disabled={stats.todayChecked} className="w-full !rounded-2xl !bg-[#d7f36b] !text-[#203b2a] shadow-[0_8px_25px_rgba(215,243,107,.18)] hover:!bg-[#e5f995]">
                  {stats.todayChecked?<><CheckCircle2 size={15}/> Today's check-in complete</>:<><Check size={15}/> I showed up today</>}
                </Button>}
        </div>
        <p className="mt-3 text-center text-[9px] leading-4 text-[#b9d0bf]">35 check-ins total · Not a consecutive-day streak</p>
      </div>
    </div>

    {isStarted && <div className="relative z-10 mt-7 border-t border-white/10 pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><p className="text-[10px] font-extrabold tracking-[.12em] text-white">YOUR CHECK-IN MILESTONES</p><p className="mt-1 text-[9px] text-[#b9d0bf]">Each mark represents one completed daily check-in.</p></div><span className="rounded-full bg-white/10 px-2.5 py-1 text-[9px] font-bold text-[#d3e3d6]">{stats.done} / 35</span></div>
      <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-14 xl:grid-cols-[repeat(35,minmax(0,1fr))]">
        {Array.from({length:35},(_,index)=>{
          const isDone=index<stats.done;
          const isCurrent=!stats.finished&&!stats.todayChecked&&index===stats.done;
          return <div key={index} title={"Check-in "+(index+1)+(isDone?" · complete":isCurrent?" · next up":" · remaining")} className={"grid h-8 min-w-0 place-items-center rounded-xl text-[9px] font-extrabold transition sm:h-9 "+(isDone?"bg-[#d7f36b] text-[#1f3b29] shadow-[0_3px_12px_rgba(215,243,107,.16)]":isCurrent?"border border-[#d7f36b] bg-white/15 text-[#eff9c9]":"bg-white/[.08] text-[#b9cdb8]")}>{isDone?<Check size={12}/>:index+1}</div>;
        })}
      </div>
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
  const formattedDate = new Intl.DateTimeFormat("en-IN",{weekday:"long",day:"numeric",month:"long"}).format(new Date());
  const metrics = [
    {label:"Active goals",value:goals.length,detail:"Things you are building",icon:Target,gradient:"from-[#e9f8e9] to-[#f7fcf5]",ink:"text-[#35754b]",dark:"dark:from-[#263e2b] dark:to-[#1c2b20]"},
    {label:"Today's actions",value:completed+"/"+todayTasks.length,detail:todayTasks.length?Math.round(completed/todayTasks.length*100)+"% completed":"Ready for your first task",icon:CheckCircle2,gradient:"from-[#eeeaff] to-[#f8f6ff]",ink:"text-[#7563c7]",dark:"dark:from-[#302c48] dark:to-[#202033]"},
    {label:"Average progress",value:average+"%",detail:"Across active goals",icon:Activity,gradient:"from-[#fff0e4] to-[#fff9f3]",ink:"text-[#c97838]",dark:"dark:from-[#453326] dark:to-[#2e251f]"}
  ];
  return <>
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#e0eadb] bg-white/80 px-3 py-1.5 shadow-sm dark:border-[#39483b] dark:bg-[#202c22]"><span className="h-2 w-2 rounded-full bg-[#95c95d] shadow-[0_0_0_4px_rgba(149,201,93,.15)]"/><span className="text-[9px] font-extrabold uppercase tracking-[.15em] text-[#6c846b] dark:text-[#b7cbb0]">{formattedDate}</span></div>
        <h1 className="text-[32px] font-black leading-[1.05] tracking-[-.055em] text-[#1b2c20] dark:text-stone-50 sm:text-[40px]">Let's make today count<span className="text-[#8fb957]">.</span></h1>
        <p className="mt-2 max-w-xl text-xs leading-6 text-stone-500 dark:text-stone-400 sm:text-sm">One clear priority. A few small wins. Bas aaj ka next step.</p>
      </div>
      <Button variant="primary" className="!rounded-2xl !px-5 !py-3" onClick={onAddGoal}><Plus size={15}/> Add a goal</Button>
    </div>
    <ChallengeCard challenge={data.challenge} onStart={onStartChallenge} onCheckin={onCheckin}/>
    <section className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
      {metrics.map(({label,value,detail,icon:Icon,gradient,ink,dark})=><Panel key={label} className={"!rounded-[24px] !border-white/80 !bg-gradient-to-br "+gradient+" "+dark+" !p-4 shadow-[0_12px_35px_rgba(30,52,34,.055)] sm:!p-5"}>
        <div className="flex items-center justify-between gap-3"><p className="text-[10px] font-extrabold uppercase tracking-[.12em] text-stone-500 dark:text-stone-300">{label}</p><span className={"grid h-10 w-10 place-items-center rounded-2xl bg-white/85 shadow-sm "+ink+" dark:bg-black/10"}><Icon size={18}/></span></div>        <p className="mt-3 text-[30px] font-black leading-none tracking-tight text-[#243328] dark:text-stone-50">{value}</p>
        <p className="mt-2 text-[10px] font-medium text-stone-500 dark:text-stone-400">{detail}</p>
      </Panel>)}
    </section>
    <section className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.12fr)_minmax(0,.88fr)]">
      <Panel className="!w-full !min-w-0 !max-w-full !overflow-hidden !rounded-[26px] !p-5 sm:!p-6">
        <div className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="text-[9px] font-extrabold tracking-[.18em] text-[#83a76b]">KEEP MOVING FORWARD</p><h3 className="mt-1 text-base font-black tracking-tight text-[#223428] dark:text-stone-100">Goals in motion</h3></div><button onClick={()=>onNavigate("goals")} className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#edf4e9] px-3 py-2 text-[10px] font-extrabold text-[#50714f] transition hover:bg-[#e1edd9] dark:bg-[#2b3d2e] dark:text-[#c5dbbc]">See all <ArrowRight size={12}/></button></div>
        {goals.length ? <div className="min-w-0 space-y-5">{goals.slice(0,4).map(goal=><div key={goal.id} className="rounded-2xl border border-[#edf1eb] bg-[#fbfcfa] p-4 dark:border-[#344137] dark:bg-[#17221a]"><div className="mb-3 flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-xs font-extrabold text-[#26372a] dark:text-stone-100">{goal.title}</p><p className="mt-1 text-[9px] font-semibold text-stone-400">{goal.area} · {localDateLabel(goal.date)}</p></div><strong className="shrink-0 rounded-lg bg-white px-2 py-1 text-[10px] font-black text-[#4d7650] shadow-sm dark:bg-[#263629] dark:text-[#c5dabb]">{goal.progress||0}%</strong></div><Progress value={goal.progress}/></div>)}</div> : <EmptyState icon={Target} title="Give your ambition a name" detail="Pick one meaningful goal. You can refine the plan as you go." action={<Button onClick={onAddGoal}><Plus size={13}/> Create a goal</Button>}/>}
      </Panel>
      <Panel className="!w-full !min-w-0 !max-w-full !overflow-hidden !rounded-[26px] !p-5 sm:!p-6">
        <div className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="text-[9px] font-extrabold tracking-[.18em] text-[#83a76b]">MAKE IT HAPPEN</p><h3 className="mt-1 text-base font-black tracking-tight text-[#223428] dark:text-stone-100">Today's actions</h3></div><button onClick={()=>onNavigate("today")} className="inline-flex items-center gap-1 rounded-full bg-[#edf4e9] px-3 py-2 text-[10px] font-extrabold text-[#50714f] transition hover:bg-[#e1edd9] dark:bg-[#2b3d2e] dark:text-[#c5dbbc]">Open list <ArrowRight size={12}/></button></div>
        {todayTasks.length ? todayTasks.slice(0,5).map(task=><TaskRow key={task.id} task={task} onToggle={onToggleTask} onDelete={onDeleteTask}/>) : <EmptyState icon={ListChecks} title="Start with one small action" detail="A short task is easier to begin than a perfect plan."/>}
        <form onSubmit={event=>{event.preventDefault();if(quickTask.trim()){onAddTask(quickTask);setQuickTask("");}}} className="mt-4 flex gap-2 rounded-2xl border border-[#e7eee4] bg-[#f7faf5] p-2 dark:border-[#344137] dark:bg-[#17221a]">
          <input className="min-w-0 flex-1 bg-transparent px-2 py-2 text-xs text-stone-800 outline-none placeholder:text-stone-400 dark:text-stone-100" value={quickTask} onChange={event=>setQuickTask(event.target.value)} placeholder="Add a quick action…" maxLength={180} required/>
          <button aria-label="Add task" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#203f2d] text-[#d7f36b] shadow-sm transition hover:bg-[#2b5a3d]"><Plus size={17}/></button>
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
    </div>    <div className="rounded-xl bg-amber-50 p-3 text-[10px] leading-5 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Payment checkout is not integrated yet. This comparison does not charge you. Premium activation is currently handled manually by the LifeOS administrator after payment verification. Image/video reminders currently use a public HTTPS link; direct upload is not available.</div>
    <div className="mt-4 flex justify-end"><Button variant="primary" onClick={onClose}>Close</Button></div>
  </AppModal>;
}

function ReminderPopup({ reminder, onClose }) {
  if(!reminder)return null;
  return <div
    className="safe-top safe-bottom fixed inset-0 z-[70] flex items-center justify-center bg-[#102018]/45 p-2 backdrop-blur-md sm:p-6"
    role="presentation"
    onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}
  >
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="lifeos-reminder-title"
      className="relative flex h-full max-h-[900px] w-full max-w-2xl flex-col overflow-hidden rounded-[28px] border border-white/80 bg-[linear-gradient(145deg,#fbfdf8_0%,#f0f6eb_56%,#f8faf5_100%)] shadow-[0_28px_100px_rgba(5,20,10,.28)] dark:border-[#435744] dark:bg-[linear-gradient(145deg,#26392b_0%,#1c2a20_58%,#202f24_100%)] sm:h-auto sm:max-h-[90dvh] sm:rounded-[32px]"
    >
      <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#cfe6b9]/55 blur-3xl dark:bg-[#8cae79]/15"/>
      <div className="relative flex items-center justify-between gap-3 border-b border-[#dce8d6]/80 px-5 pb-4 pt-5 dark:border-white/10 sm:px-8 sm:pt-7">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/90 text-[#547c51] shadow-sm ring-1 ring-[#dce8d6] dark:bg-white/10 dark:text-[#d5edc8] dark:ring-white/10"><BellRing size={20}/></span>
          <div className="min-w-0">
            <p className="text-[9px] font-black tracking-[.2em] text-[#71906b] dark:text-[#b9d4ad]">LIFEOS · A MOMENT FOR YOU</p>
            <p className="mt-1 text-[10px] font-semibold text-[#8b9a85] dark:text-[#aab9a7]">A gentle nudge for your next step</p>
          </div>
        </div>
        <button onClick={onClose} aria-label="Close reminder" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#e0e9dc] bg-white/85 text-[#61745e] transition hover:bg-white hover:text-[#284b32] dark:border-white/10 dark:bg-white/10 dark:text-stone-200"><X size={18}/></button>
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-6 sm:px-8 sm:py-8">
        <div className="mb-5 inline-flex w-fit items-center gap-2 rounded-full border border-[#dce9d5] bg-white/75 px-3 py-1.5 text-[9px] font-extrabold tracking-[.12em] text-[#688463] shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-[#c1d9b8]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#91bd6f] shadow-[0_0_0_4px_rgba(145,189,111,.14)]"/> YOUR REMINDER
        </div>
        <h2 id="lifeos-reminder-title" className="max-w-xl break-words text-2xl font-black leading-tight tracking-[-.035em] text-[#203728] dark:text-stone-50 sm:text-3xl">
          {reminder.title||"LifeOS reminder"}
        </h2>
        {reminder.message&&<p className="mt-5 whitespace-pre-wrap break-words rounded-2xl border border-white/90 bg-white/75 p-5 text-base leading-8 text-[#536653] shadow-[0_8px_28px_rgba(42,67,40,.045)] dark:border-white/10 dark:bg-white/[.06] dark:text-[#d0ddcd] sm:p-6 sm:text-lg">
          {reminder.message}
        </p>}
        {reminder.contentType==="image"&&reminder.mediaUrl&&<div className="mt-5 rounded-2xl border border-white/90 bg-white/65 p-2 dark:border-white/10 dark:bg-black/10"><img src={reminder.mediaUrl} alt={reminder.title||"Reminder"} className="max-h-[42dvh] w-full rounded-xl object-contain sm:max-h-[48dvh]"/></div>}
        {reminder.contentType==="video"&&reminder.mediaUrl&&<div className="mt-5 overflow-hidden rounded-2xl bg-black shadow-lg"><video src={reminder.mediaUrl} controls playsInline className="max-h-[42dvh] w-full sm:max-h-[48dvh]"/></div>}
        {!reminder.message&&reminder.contentType!=="image"&&reminder.contentType!=="video"&&<p className="mt-5 text-sm leading-7 text-[#71816f] dark:text-[#b8c8b4]">Pause for a breath. Choose one small action and give it your attention.</p>}
        <div className="mt-auto min-h-5"/>
      </div>

      <div className="relative border-t border-[#dce8d6]/80 bg-white/55 px-5 pb-5 pt-4 dark:border-white/10 dark:bg-black/10 sm:px-8 sm:pb-7">
        <button onClick={onClose} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#294d35] px-5 py-3 text-sm font-extrabold text-white shadow-[0_8px_24px_rgba(41,77,53,.2)] transition hover:bg-[#355f42] active:scale-[.99] dark:bg-[#cfe6b8] dark:text-[#1d3424] dark:hover:bg-[#dcefca]">
          <CheckCircle2 size={18}/> Done, back to my day
        </button>
        <p className="mt-3 text-center text-[9px] font-medium text-[#879684] dark:text-[#9eaf9c]">One small step is enough.</p>
      </div>
    </section>
  </div>;
}

function SettingsPage({ account, theme, onTheme, localReminders, onLocalReminders, onEnablePush, onEnableLocalNotifications, onDisablePush, onTestNotifications, pushEnabled, pushServerConfigured, onSync, syncStatus, lastSync, onInstall, onLogout, onRefreshAccount, onUpdatePreferences, onExport, onImport, onClear, isPremium, canTrack, trialDaysLeft, onUpgrade, onSaveReminders }) {
  const preferences = account?.preferences || {};
  const remindersOn = account?.status === "approved" ? preferences.hourlyReminders !== false : localReminders.enabled;
  const [pushBusy,setPushBusy]=useState(false);
  const [testBusy,setTestBusy]=useState(false);
  const notificationPermission = typeof window === "undefined" || !("Notification" in window)
    ? "unsupported"
    : Notification.permission;
  async function runNotificationTest() {
    setTestBusy(true);
    try { await onTestNotifications(); }
    finally { setTestBusy(false); }
  }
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
        <h2 className="mb-4 text-sm font-extrabold text-stone-900 dark:text-stone-100">Notification centre</h2>
        <div className="flex flex-col gap-3 rounded-xl bg-[#f0f4ed] p-4 dark:bg-[#29392c] sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold text-stone-800 dark:text-stone-100">Gentle hourly reset</p>
            <p className="mt-1 text-[10px] leading-5 text-stone-500 dark:text-stone-400">The standard reminder runs at the start of each hour from 09:00 to 21:00. Custom Premium reminders follow the schedule you create.</p>
            <p className="mt-2 text-[9px] font-bold text-stone-500 dark:text-stone-400">Device permission: <span className={notificationPermission==="granted"?"text-emerald-700 dark:text-emerald-300":notificationPermission==="denied"?"text-rose-600 dark:text-rose-300":"text-amber-700 dark:text-amber-300"}>{notificationPermission}</span> · Background push: {account?.status==="approved"?(pushEnabled?"connected":pushServerConfigured?"not connected":"server keys missing"):"requires account approval"}</p>
          </div>
          <button onClick={toggleReminders} disabled={!canTrack} className={"relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-40 "+(remindersOn?"bg-[#517a55]":"bg-stone-300 dark:bg-[#4b574c]")} aria-label="Toggle hourly reminders"><span className={"absolute top-1 h-4 w-4 rounded-full bg-white transition "+(remindersOn?"left-6":"left-1")}/></button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-100 pt-4 dark:border-[#344137]">
          {account?.status==="approved"
            ? <Button variant={pushEnabled?"secondary":"primary"} disabled={pushBusy||!canTrack} onClick={togglePush}>{pushBusy?"Please wait…":pushEnabled?"Disable notifications on this device":"Enable notifications"}</Button>
            : <Button onClick={onEnableLocalNotifications} disabled={!canTrack}><BellRing size={13}/> Allow device alerts</Button>}
          <Button variant="secondary" disabled={testBusy||!canTrack} onClick={runNotificationTest}>{testBusy?"Sending test…":<><BellRing size={13}/> Send test alert</>}</Button>
        </div>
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

function sameApplicationServerKey(currentKey, expectedKey) {
  if (!currentKey || currentKey.byteLength !== expectedKey.byteLength) return false;
  const current = new Uint8Array(currentKey);
  return expectedKey.every((value, index) => value === current[index]);
}

async function ensureDevicePushSubscription(registration, publicKey) {
  const expectedKey = urlBase64ToUint8Array(publicKey);
  let subscription = await registration.pushManager.getSubscription();

  // Refresh a stale browser subscription after a VAPID key rotation.
  if (subscription && !sameApplicationServerKey(subscription.options?.applicationServerKey, expectedKey)) {
    try {
      await apiRequest("/api/push/unsubscribe", {
        method: "POST",
        body: { endpoint: subscription.endpoint }
      });
    } catch {}
    await subscription.unsubscribe();
    subscription = null;
  }

  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: expectedKey
    });
  }

  await apiRequest("/api/push/subscribe", {
    method: "POST",
    body: { subscription: subscription.toJSON() }
  });
  return subscription;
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
  const [pushServerConfigured,setPushServerConfigured] = useState(false);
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

  useEffect(()=>{
    const params=new URLSearchParams(window.location.search);
    if(params.get("water")==="1"&&isAdmin)setView("mission365");
  },[isAdmin]);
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
    navigator.serviceWorker.register("/sw.js",{updateViaCache:"none"})
      .then(registration=>registration.update().catch(()=>{}))
      .catch(error=>console.warn("LifeOS service worker registration failed:",error));
  },[]);

  useEffect(()=>{
    let cancelled=false;
    if(!isApproved){
      setPushEnabled(false);
      setPushServerConfigured(false);
      return()=>{cancelled=true;};
    }
    (async()=>{
      try{
        if(!("serviceWorker" in navigator)||!("PushManager" in window)){
          if(!cancelled)setPushEnabled(false);
          return;
        }
        const registration=await navigator.serviceWorker.ready;
        const subscription=await registration.pushManager.getSubscription();
        const status=await apiRequest("/api/push/status");
        if(!cancelled){
          setPushServerConfigured(Boolean(status.pushConfigured));
          setPushEnabled(Boolean(subscription&&status.deviceSubscriptions>0&&Notification.permission==="granted"));
        }
      }catch{
        if(!cancelled){
          setPushEnabled(false);
          setPushServerConfigured(false);
        }
      }
    })();
    return()=>{cancelled=true;};
  },[account?.id,isApproved]);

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
    if(!canTrack||!enabled)return;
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
      const hourlyReminder={
        id:"free-default",
        title:"LifeOS · Hourly reset",
        message:"Ek minute pause lo. Paani piyo, breathe karo, aur apna next meaningful step choose karo.",
        contentType:"text",
        channels:{popup:true}
      };
      setActiveReminder(hourlyReminder);
      if("Notification" in window&&Notification.permission==="granted"&&!pushEnabled){
        navigator.serviceWorker.ready
          .then(reg=>reg.showNotification(hourlyReminder.title,{body:hourlyReminder.message,icon:"/icon.svg",tag:"local-hourly-reset"}))
          .catch(error=>console.warn("LifeOS local notification failed:",error));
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
    if(!reminderId)return;    const found=(account?.preferences?.reminders||[]).find(reminder=>reminder.id===reminderId);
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
    const currentStats=getChallengeStats(data.challenge,TODAY());
    if(currentStats.started&&!window.confirm("Start a fresh 35-check-in journey? Your previous challenge progress will be replaced."))return;
    setData(previous=>({...previous,challenge:createChallenge(TODAY())}));
    notify("Your 35-check-in journey has started. Your first check-in is ready.");
  }
  function checkinChallenge(){if(!requireTracking())return;
    const result=recordDailyCheckin(data.challenge,TODAY());
    if(!result.added){
      if(result.reason==="not-started")notify("Start your 35-check-in journey before checking in.");
      else if(result.reason==="finished")notify("You've completed all 35 check-ins. Start a new journey when you're ready.");
      else notify("Today's check-in is already complete. Come back tomorrow for the next one.");
      return;
    }
    setData(previous=>({...previous,challenge:recordDailyCheckin(previous.challenge,TODAY()).challenge}));
    notify("Check-in saved. One more promise kept.");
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
    if(!("Notification" in window)||!("serviceWorker" in navigator)||!("PushManager" in window)){notify("This browser does not support web push notifications.");return;}
    try{
      const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
      if(permission!=="granted"){notify("Notification permission was not granted. Check the phone's app/site notification settings.");return;}
      const keyResponse=await apiRequest("/api/push/public-key");
      const registration=await navigator.serviceWorker.ready;
      await ensureDevicePushSubscription(registration,keyResponse.publicKey);
      setPushEnabled(true);
      notify("This device is connected to LifeOS background push.");
    }catch(error){notify(error.message||"Could not enable notifications on this device.");}
  }

  async function testNotifications(){
    if(!("Notification" in window)||!("serviceWorker" in navigator)){
      notify("This browser does not support device notifications.");
      return;
    }
    const isStandalone=window.matchMedia("(display-mode: standalone)").matches||window.navigator.standalone===true;
    if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&!isStandalone){
      notify("On iPhone, install LifeOS on the Home Screen and open the installed app before testing notifications.");
      return;
    }
    const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
    if(permission!=="granted"){
      notify("Notifications are blocked. Allow LifeOS notifications in your phone's app/site settings.");
      return;
    }

    const testReminder={
      id:"device-test",
      title:"LifeOS · Test alert",
      message:"Your in-app alert is working. We are checking background delivery too.",
      contentType:"text",
      channels:{popup:true}
    };
    setActiveReminder(testReminder);

    if(isApproved){
      try{
        const keyResponse=await apiRequest("/api/push/public-key");
        const registration=await navigator.serviceWorker.ready;
        await ensureDevicePushSubscription(registration,keyResponse.publicKey);
        setPushEnabled(true);
        const result=await apiRequest("/api/push/test",{method:"POST",body:{}});
        notify("Background test notification sent to "+result.sent+" device(s).");
        return;
      }catch(error){
        try{
          const registration=await navigator.serviceWorker.ready;
          await registration.showNotification("LifeOS · Local test alert",{
            body:"The in-app alert works, but background push could not be verified: "+(error.message||"server error"),
            icon:"/icon.svg",
            tag:"lifeos-local-test"
          });
        }catch{}
        notify("In-app test shown. Background push test failed: "+(error.message||"unknown error"));
        return;
      }
    }

    try{
      const registration=await navigator.serviceWorker.ready;
      await registration.showNotification("LifeOS · Device test alert",{
        body:"Your device notification permission and service worker are working.",
        icon:"/icon.svg",
        tag:"lifeos-local-test"
      });
      notify("Local device test notification sent. Background push needs an approved account.");
    }catch(error){
      notify("The in-app alert is shown, but the phone notification failed: "+(error.message||"unknown error"));
    }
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

  return <div className="min-h-screen bg-[radial-gradient(ellipse_at_90%_0%,rgba(213,235,187,.28),transparent_36%),linear-gradient(145deg,#f7f9f5_0%,#f1f5f0_55%,#f5f6f9_100%)] text-stone-900 dark:bg-[radial-gradient(ellipse_at_90%_0%,rgba(75,111,78,.15),transparent_36%),linear-gradient(145deg,#172019_0%,#172019_55%,#1b2020_100%)] dark:text-stone-100">
    <Sidebar view={view} account={account} onNavigate={navigate} onAccount={()=>setAccountOpen(true)} />
    <div className="min-h-screen lg:pl-[264px]">
      <Topbar view={view} account={account} syncStatus={syncStatus} onAccount={()=>setAccountOpen(true)} theme={theme} onTheme={()=>setTheme(current=>current==="dark"?"light":"dark")} onMenu={()=>setMobileMenu(value=>!value)} />
      {mobileMenu&&<div className="fixed inset-0 z-40 bg-[#101710]/45 lg:hidden" onClick={()=>setMobileMenu(false)}><aside className="h-full w-[min(82vw,290px)] bg-[#14251c] p-5 text-white shadow-2xl" onClick={event=>event.stopPropagation()}><div className="mb-7 flex items-center justify-between"><strong className="text-lg font-extrabold text-white">LifeOS<span className="text-[#d7f36b]">.</span></strong><button onClick={()=>setMobileMenu(false)} aria-label="Close menu"><X size={18}/></button></div>{[...MAIN_NAV.filter(item=>item.id!=="mission365"),...(isAdmin?[{id:"mission365",label:"Mission 365",icon:Award},{id:"admin",label:"Admin requests",icon:Users}]:[])].map(({id,label,icon:Icon})=><button key={id} onClick={()=>navigate(id)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-xs font-bold text-[#b7c8ba] hover:bg-white/10 hover:text-white"><Icon size={17}/>{label}</button>)}<button onClick={()=>{setMobileMenu(false);setAccountOpen(true);}} className="mt-4 flex w-full items-center gap-3 border-t border-white/10 px-3 pt-4 text-left text-xs font-bold text-white"><UserRound size={17}/> Account / LifeOS ID</button></aside></div>}
      <main className="mx-auto max-w-[1440px] px-4 pb-28 pt-6 sm:px-7 sm:pt-8 lg:px-10 lg:pb-12">
        {account?.status==="pending"&&<div className="mb-5 flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900/60 dark:bg-amber-950/30 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-2.5"><Clock3 size={15} className="mt-0.5 shrink-0 text-amber-700 dark:text-amber-300"/><p className="text-[11px] leading-5 text-amber-800 dark:text-amber-200"><strong>ID {account.publicId} is awaiting admin approval.</strong> Your work is saving locally; cloud sync activates after approval.</p></div><button onClick={refreshAccount} className="self-start text-[10px] font-extrabold text-amber-800 underline dark:text-amber-200">Check status</button></div>}
        {!isPremium&&canTrack&&<div className="mb-5 flex flex-col gap-2 rounded-2xl border border-[#d8e5ce] bg-[#f0f6e9] px-4 py-3 dark:border-[#4a6244] dark:bg-[#29392b] sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-2.5"><Sparkles size={15} className="mt-0.5 shrink-0 text-[#5e805c] dark:text-[#bdd3b4]"/><p className="text-[11px] leading-5 text-[#405d42] dark:text-[#d4e2ce]"><strong>{trialDaysLeft} days left in your free 5-day trial.</strong> Your progress stays saved. Premium keeps tracking active and unlocks custom alerts.</p></div><button onClick={()=>setUpgradeOpen(true)} className="self-start text-[10px] font-extrabold text-[#426b4b] underline dark:text-[#c8dfbf]">Explore Premium</button></div>}
        {account?.status==="rejected"&&<div className="mb-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-[11px] text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">Your LifeOS ID request was declined. Your local workspace is still available on this device.</div>}
        {!canTrack&&<div className="mb-5 flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-900/50 dark:bg-rose-950/30 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-[11px] font-extrabold text-rose-800 dark:text-rose-200">Your free 5-day tracking period has ended.</p><p className="mt-1 text-[10px] text-rose-700 dark:text-rose-300">Your saved data is still viewable and exportable. Upgrade to continue editing and syncing.</p></div><Button variant="primary" onClick={()=>setUpgradeOpen(true)}><Sparkles size={13}/> Explore Premium</Button></div>}
        {!auth.serverAvailable&&<div className="mb-5 flex items-center gap-2 rounded-xl border border-stone-200 bg-white/70 px-3 py-2.5 text-[10px] text-stone-500 dark:border-[#344137] dark:bg-[#1d2a20] dark:text-stone-400"><CloudOff size={13}/> Offline / server unavailable · Local saving is active.</div>}
        {view==="home"&&<Dashboard data={data} onNavigate={navigate} onStartChallenge={startChallenge} onCheckin={checkinChallenge} onAddGoal={()=>setGoalModal({})} onAddTask={addTask} onToggleTask={toggleTask} onDeleteTask={deleteTask}/>}
        {view==="goals"&&<GoalsPage goals={renderedGoals} onCreate={()=>setGoalModal({})} onEdit={goal=>setGoalModal({...goal})} onDelete={deleteGoal} onProgress={progressGoal}/>}
        {view==="today"&&<TodayPage tasks={renderedTasks} habits={renderedHabits} onAddTask={addTask} onToggleTask={toggleTask} onDeleteTask={deleteTask} onAddHabit={addHabit} onToggleHabit={toggleHabit} onDeleteHabit={deleteHabit}/>}
        {view==="notes"&&<NotesPage notes={renderedNotes} onCreate={()=>setNoteModal(true)} onDelete={deleteNote}/>}
        {view==="settings"&&<SettingsPage account={account} theme={theme} onTheme={setTheme} localReminders={localReminders} onLocalReminders={setLocalReminders} onEnablePush={enablePush} onEnableLocalNotifications={enableLocalNotifications} onDisablePush={disablePush} onTestNotifications={testNotifications} pushEnabled={pushEnabled} pushServerConfigured={pushServerConfigured} onSync={syncNow} syncStatus={syncStatus} lastSync={lastSync} onInstall={installApp} onLogout={logout} onRefreshAccount={refreshAccount} onUpdatePreferences={updatePreferences} onExport={exportBackup} onImport={()=>document.getElementById("lifeos-import")?.click()} onClear={clearLocalData} isPremium={isPremium} canTrack={canTrack} trialDaysLeft={trialDaysLeft} onUpgrade={()=>setUpgradeOpen(true)} onSaveReminders={savePremiumReminders}/>}
        {view==="mission365"&&isAdmin&&<Mission365 />}
        {view==="mission365"&&!isAdmin&&<EmptyState icon={ShieldCheck} title="Admin access only" detail="Mission 365 is available only to the configured administrator."/>}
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