import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDownToLine, ArrowRight, ArrowUpRight, Bell, BookOpen,
  BriefcaseBusiness, CalendarDays, Check, CheckCheck, ChevronDown,
  ChevronRight, CircleHelp, Clock3, Cloud, Dumbbell, LayoutDashboard,
  ListChecks, Menu, Moon, MoreHorizontal, Plus, Search, Settings2,
  Sparkles, StickyNote, Sun, Target, Trash2, Upload, Wallet, X, Zap
} from "lucide-react";

const STORAGE_KEY = "lifeos-data-v2";
const TODAY = () => {
  const date = new Date();
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
};
const makeId = () => globalThis.crypto?.randomUUID?.() ?? `life-${Date.now()}-${Math.random().toString(16).slice(2)}`;
const emptyData = { goals: [], tasks: [], habits: [], notes: [] };
const AREAS = [
  { label: "Career", icon: BriefcaseBusiness, color: "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300" },
  { label: "Health", icon: Dumbbell, color: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300" },
  { label: "Business", icon: Activity, color: "bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300" },
  { label: "Finance", icon: Wallet, color: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300" },
  { label: "Learning", icon: BookOpen, color: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300" },
  { label: "Personal", icon: Sparkles, color: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" },
];
const NAVIGATION = [
  { id: "home", label: "Overview", icon: LayoutDashboard },
  { id: "goals", label: "My goals", icon: Target },
  { id: "today", label: "Daily actions", icon: ListChecks },
  { id: "notes", label: "Notes", icon: StickyNote },
];
const formatDate = (date = new Date(), options = { weekday: "long", day: "numeric", month: "long" }) =>
  new Intl.DateTimeFormat("en-IN", options).format(date);
const formatTarget = (value) => value
  ? formatDate(new Date(`${value}T00:00:00`), { day: "numeric", month: "short", year: "numeric" })
  : "No target date";
const safeLoad = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    return {
      ...emptyData,
      goals: Array.isArray(parsed.goals) ? parsed.goals : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      theme: ["system", "light", "dark"].includes(parsed.theme) ? parsed.theme : "system",
    };
  } catch {
    return { ...emptyData, theme: "system" };
  }
};

function Button({ children, variant = "secondary", className = "", ...props }) {
  const base = "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50";
  const styles = {
    primary: "bg-[#49674d] text-white shadow-sm hover:bg-[#3c5740] dark:bg-[#9fbd9e] dark:text-[#142216] dark:hover:bg-[#b0c9ad]",
    secondary: "border border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50 dark:border-[#354238] dark:bg-[#202a22] dark:text-stone-200 dark:hover:bg-[#29352b]",
    ghost: "text-stone-500 hover:bg-stone-100 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-[#29352b] dark:hover:text-stone-100",
    danger: "bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300",
  };
  return <button className={`${base} ${styles[variant]} ${className}`} {...props}>{children}</button>;
}

function SectionHeading({ eyebrow, title, description, action }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="mb-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#648168] dark:text-[#a8c3a5]">{eyebrow}</p>
        <h1 className="font-[Manrope,Inter,ui-sans-serif] text-3xl font-extrabold tracking-[-.055em] text-stone-900 dark:text-stone-50 sm:text-[34px]">{title}</h1>
        <p className="mt-2 max-w-xl text-sm leading-6 text-stone-500 dark:text-stone-400">{description}</p>
      </div>
      {action}
    </div>
  );
}

function ProgressBar({ value = 0 }) {
  const percent = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-[#303c32]">
      <div className="h-full rounded-full bg-[#6f8c6f] transition-all duration-300 dark:bg-[#a4c29e]" style={{ width: `${percent}%` }} />
    </div>
  );
}

function EmptyState({ icon: Icon = Sparkles, title, description, action }) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-stone-200 bg-white/70 px-5 py-9 text-center dark:border-[#39463b] dark:bg-[#202a22]/60">
      <span className="mb-3 grid h-11 w-11 place-items-center rounded-2xl bg-[#edf3eb] text-[#58745b] dark:bg-[#2c3d2e] dark:text-[#b2c9ac]"><Icon size={20} /></span>
      <h3 className="text-sm font-bold text-stone-800 dark:text-stone-100">{title}</h3>
      <p className="mt-1 max-w-xs text-xs leading-5 text-stone-500 dark:text-stone-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function Sidebar({ view, onNavigate, completedToday, activeGoals }) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col border-r border-stone-200/80 bg-white px-5 py-7 dark:border-[#303b31] dark:bg-[#1c251e] lg:flex">
      <a href="#home" onClick={(e) => { e.preventDefault(); onNavigate("home"); }} className="mb-12 flex items-center gap-3 px-2">
        <span className="grid h-10 w-10 place-items-center rounded-[14px] bg-[#49674d] text-xl font-black text-white shadow-sm">L</span>
        <span><strong className="block text-lg font-extrabold tracking-tight text-stone-900 dark:text-stone-50">LifeOS</strong><small className="mt-0.5 block text-[8px] font-bold tracking-[.2em] text-stone-400">YOUR PERSONAL SPACE</small></span>
      </a>
      <p className="mb-3 px-3 text-[9px] font-bold tracking-[.2em] text-stone-400">WORKSPACE</p>
      <nav className="space-y-1">
        {NAVIGATION.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => onNavigate(id)} className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-[13px] font-semibold transition ${view === id ? "bg-[#edf3eb] text-[#405e43] dark:bg-[#2b3b2d] dark:text-[#c2d7bc]" : "text-stone-500 hover:bg-stone-50 hover:text-stone-800 dark:text-stone-400 dark:hover:bg-[#263128] dark:hover:text-stone-100"}`}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            {id === "goals" && <span className="ml-auto rounded-full bg-white/80 px-2 py-0.5 text-[10px] text-stone-500 dark:bg-[#1b251d]">{activeGoals}</span>}
            {id === "today" && <span className="ml-auto rounded-full bg-white/80 px-2 py-0.5 text-[10px] text-stone-500 dark:bg-[#1b251d]">{completedToday}</span>}
          </button>
        ))}
      </nav>
      <div className="mt-auto">
        <div className="mb-5 rounded-2xl bg-[#f0f4ed] p-4 dark:bg-[#29372b]">
          <Sparkles size={17} className="mb-3 text-[#607e61]" />
          <p className="text-[12px] font-semibold leading-5 text-[#344c36] dark:text-[#d2e0ce]">Small steps, taken daily, create a different life.</p>
          <p className="mt-3 text-[8px] font-bold tracking-[.18em] text-[#829780]">ONE DAY AT A TIME</p>
        </div>
        <button onClick={() => onNavigate("settings")} className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-[13px] font-semibold ${view === "settings" ? "bg-[#edf3eb] text-[#405e43] dark:bg-[#2b3b2d] dark:text-[#c2d7bc]" : "text-stone-500 hover:bg-stone-50 dark:text-stone-400 dark:hover:bg-[#263128]"}`}>
          <Settings2 size={18} /><span>Settings & backup</span>
        </button>
        <div className="mt-4 flex items-center gap-3 border-t border-stone-100 px-2 pt-5 dark:border-[#303b31]">
          <div className="grid h-9 w-9 place-items-center rounded-full bg-[#dfe9d9] text-xs font-bold text-[#49674d] dark:bg-[#364a37] dark:text-[#c7dabe]">Y</div>
          <div><p className="text-xs font-bold text-stone-800 dark:text-stone-100">Your space</p><p className="mt-0.5 text-[10px] text-stone-400">Personal workspace</p></div>
        </div>
      </div>
    </aside>
  );
}

function Topbar({ view, theme, onThemeToggle, onNavigate, onMenu }) {
  const current = [...NAVIGATION, { id: "settings", label: "Settings" }].find((item) => item.id === view)?.label || "Overview";
  return (
    <header className="sticky top-0 z-20 flex h-[68px] items-center justify-between border-b border-stone-200/80 bg-[#f6f7f4]/90 px-4 backdrop-blur-xl dark:border-[#303b31] dark:bg-[#171e18]/90 sm:px-7 lg:px-10">
      <div className="flex items-center gap-3">
        <button onClick={onMenu} className="grid h-9 w-9 place-items-center rounded-xl border border-stone-200 bg-white text-stone-600 dark:border-[#354238] dark:bg-[#202a22] dark:text-stone-200 lg:hidden" aria-label="Open navigation"><Menu size={17} /></button>
        <div className="flex items-center gap-2 text-xs"><span className="hidden text-stone-400 sm:inline">Workspace</span><ChevronRight size={13} className="hidden text-stone-300 sm:block" /><strong className="text-stone-800 dark:text-stone-100">{current}</strong></div>
      </div>
      <div className="flex items-center gap-2 sm:gap-4">
        <span className="hidden text-[11px] text-stone-400 sm:inline">{formatDate()}</span>
        <button onClick={onThemeToggle} aria-label="Toggle colour theme" title="Toggle colour theme" className="grid h-9 w-9 place-items-center rounded-xl border border-stone-200 bg-white text-stone-600 transition hover:border-stone-300 dark:border-[#354238] dark:bg-[#202a22] dark:text-stone-200">
          {document.documentElement.classList.contains("dark") ? <Sun size={16} /> : <Moon size={16} />}
        </button>
        <button onClick={() => onNavigate("settings")} className="grid h-8 w-8 place-items-center rounded-full bg-[#dfe9d9] text-[11px] font-bold text-[#49674d] dark:bg-[#364a37] dark:text-[#c7dabe]">Y</button>
      </div>
    </header>
  );
}

function MobileNav({ view, onNavigate }) {
  const items = [...NAVIGATION, { id: "settings", label: "More", icon: Settings2 }];
  return (
    <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-stone-200 bg-white/95 px-2 pt-2 backdrop-blur-xl dark:border-[#303b31] dark:bg-[#1c251e]/95 lg:hidden">
      {items.map(({ id, label, icon: Icon }) => (
        <button key={id} onClick={() => onNavigate(id)} className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[9px] font-semibold ${view === id ? "text-[#49674d] dark:text-[#b8d0b1]" : "text-stone-400"}`}>
          <Icon size={19} strokeWidth={view === id ? 2.3 : 1.7} /><span>{label === "Daily actions" ? "Today" : label}</span>
        </button>
      ))}
    </nav>
  );
}

function Dashboard({ data, onNavigate, onAddGoal, onAddTask, onToggleTask, onDeleteTask }) {
  const tasks = data.tasks.filter((task) => task.date === TODAY());
  const completed = tasks.filter((task) => task.done).length;
  const goals = data.goals.filter((goal) => !goal.done);
  const average = goals.length ? Math.round(goals.reduce((sum, goal) => sum + (Number(goal.progress) || 0), 0) / goals.length) : 0;
  const [quickTask, setQuickTask] = useState("");
  return (
    <>
      <SectionHeading eyebrow={formatDate().toUpperCase()} title="A little progress, every day." description="Good things take time. Bas aaj ka next step le lo." action={<Button variant="primary" onClick={onAddGoal}><Plus size={16} /> Add a goal</Button>} />
      <section className="relative mb-5 overflow-hidden rounded-[24px] bg-[#e4ecdf] px-6 py-7 text-[#263a29] dark:bg-[#2d3e30] dark:text-[#e7f0e3] sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -right-8 -top-24 h-64 w-64 rounded-full border border-[#6e896d]/20 shadow-[0_0_0_26px_rgba(91,121,91,0.04),0_0_0_55px_rgba(91,121,91,0.025)]" />
        <div className="relative z-10 flex items-end justify-between gap-5">
          <div><p className="text-[9px] font-bold tracking-[.2em] text-[#71876c] dark:text-[#b4c9aa]">YOUR SPACE. YOUR PACE.</p><h2 className="mt-3 max-w-md text-[22px] font-extrabold leading-tight tracking-[-.04em] sm:text-[26px]">Build a life that feels like yours.</h2><p className="mt-2 text-xs text-[#687d65] dark:text-[#c0d1b9]">Focus on what matters. One small action at a time.</p></div>
          <div className="hidden text-right sm:block"><p className="text-4xl font-extrabold tracking-tight">{new Date().getDate()}</p><p className="mt-1 text-[10px] text-[#71876c] dark:text-[#b4c9aa]">{formatDate(new Date(), { month: "long", year: "numeric" })}</p></div>
        </div>
      </section>
      <section className="mb-5 grid grid-cols-3 gap-2.5 sm:gap-4">
        {[
          { label: "Active goals", value: goals.length, note: "Things you're working towards", icon: Target },
          { label: "Today done", value: `${completed}/${tasks.length}`, note: "Daily actions completed", icon: CheckCheck },
          { label: "Goal progress", value: `${average}%`, note: "Average across active goals", icon: Activity },
        ].map(({ label, value, note, icon: Icon }) => <article key={label} className="rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-[0_5px_20px_rgba(31,44,32,.025)] dark:border-[#303b31] dark:bg-[#1e281f] sm:p-5"><div className="flex items-center justify-between gap-1"><span className="text-[10px] font-medium text-stone-500 dark:text-stone-400 sm:text-xs">{label}</span><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#edf3eb] text-[#5a785c] dark:bg-[#2c3c2e] dark:text-[#b4cbaa]"><Icon size={14} /></span></div><p className="mt-3 text-[23px] font-extrabold tracking-tight text-stone-900 dark:text-stone-50 sm:text-[28px]">{value}</p><p className="mt-1 hidden text-[10px] text-stone-400 sm:block">{note}</p></article>)}
      </section>
      <section className="grid gap-4 xl:grid-cols-[1.2fr_.9fr]">
        <article className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-[0_5px_20px_rgba(31,44,32,.025)] dark:border-[#303b31] dark:bg-[#1e281f]">
          <div className="mb-5 flex items-center justify-between"><h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Goals in motion</h3><button onClick={() => onNavigate("goals")} className="text-[11px] font-bold text-[#648168] hover:text-[#405e43] dark:text-[#a8c3a5]">See all <ArrowRight size={12} className="ml-1 inline" /></button></div>
          <div className="space-y-5">
            {goals.length ? goals.slice(0, 4).map((goal) => <div key={goal.id}><div className="mb-2 flex items-center justify-between gap-3"><div className="min-w-0"><p className="truncate text-xs font-semibold text-stone-800 dark:text-stone-100">{goal.title}</p><p className="mt-1 text-[10px] text-stone-400">{goal.area} · {formatTarget(goal.date)}</p></div><span className="text-[10px] font-bold text-stone-500 dark:text-stone-400">{goal.progress || 0}%</span></div><ProgressBar value={goal.progress} /></div>) : <EmptyState icon={Target} title="Start with one goal" description="Choose something important and give it a clear next step." action={<Button onClick={onAddGoal} variant="secondary"><Plus size={14} /> Create a goal</Button>} />}
          </div>
        </article>
        <article className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-[0_5px_20px_rgba(31,44,32,.025)] dark:border-[#303b31] dark:bg-[#1e281f]">
          <div className="mb-4 flex items-center justify-between"><h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">Today's actions</h3><button onClick={() => onNavigate("today")} className="text-[11px] font-bold text-[#648168] dark:text-[#a8c3a5]">View all <ArrowRight size={12} className="ml-1 inline" /></button></div>
          <div className="space-y-1">
            {tasks.length ? tasks.slice(0, 4).map((task) => <TaskRow key={task.id} task={task} onToggle={onToggleTask} onDelete={onDeleteTask} compact />) : <EmptyState icon={ListChecks} title="Keep it simple" description="Add one small action for today." />}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); if (quickTask.trim()) { onAddTask(quickTask); setQuickTask(""); } }} className="mt-4 flex gap-2">
            <input value={quickTask} onChange={(e) => setQuickTask(e.target.value)} maxLength={120} required placeholder="What will you do today?" className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs outline-none transition placeholder:text-stone-400 focus:border-[#8da58d] dark:border-[#354238] dark:bg-[#19221b] dark:text-stone-100" />
            <button aria-label="Add action" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#49674d] text-white hover:bg-[#3c5740] dark:bg-[#9fbd9e] dark:text-[#142216]"><Plus size={18} /></button>
          </form>
        </article>
      </section>
    </>
  );
}

function TaskRow({ task, onToggle, onDelete, compact = false }) {
  return (
    <div className={`group flex items-center gap-3 border-b border-stone-100 py-3 last:border-0 dark:border-[#303b31] ${compact ? "py-2.5" : ""}`}>
      <button onClick={() => onToggle(task.id)} aria-label={task.done ? "Mark incomplete" : "Mark complete"} className={`grid h-[19px] w-[19px] shrink-0 place-items-center rounded-md border transition ${task.done ? "border-[#58775b] bg-[#58775b] text-white dark:border-[#a7c4a0] dark:bg-[#a7c4a0] dark:text-[#1b281d]" : "border-stone-300 bg-white text-transparent hover:border-[#6c8b6e] dark:border-[#566458] dark:bg-[#202a22]"}`}><Check size={12} strokeWidth={3} /></button>
      <span className={`min-w-0 flex-1 text-xs ${task.done ? "text-stone-400 line-through" : "text-stone-700 dark:text-stone-200"}`}>{task.text}</span>
      <button onClick={() => onDelete(task.id)} aria-label="Delete action" className="grid h-7 w-7 place-items-center rounded-lg text-stone-300 opacity-100 transition hover:bg-rose-50 hover:text-rose-600 dark:text-stone-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 sm:opacity-0 sm:group-hover:opacity-100"><Trash2 size={13} /></button>
    </div>
  );
}

function GoalsPage({ goals, onCreate, onEdit, onDelete, onProgress }) {
  const [filter, setFilter] = useState("All");
  const filtered = goals.filter((goal) => filter === "All" || goal.area === filter);
  return (
    <>
      <SectionHeading eyebrow="THINK LONG TERM" title="Your goals" description="Big goals become manageable when you break them into smaller steps." action={<Button variant="primary" onClick={onCreate}><Plus size={16} /> New goal</Button>} />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {["All", ...AREAS.map((area) => area.label)].map((name) => <button key={name} onClick={() => setFilter(name)} className={`rounded-full px-3.5 py-2 text-[11px] font-semibold transition ${filter === name ? "bg-[#49674d] text-white dark:bg-[#9fbd9e] dark:text-[#142216]" : "border border-stone-200 bg-white text-stone-500 hover:border-stone-300 dark:border-[#354238] dark:bg-[#202a22] dark:text-stone-400"}`}>{name}</button>)}
      </div>
      {filtered.length ? <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">{filtered.map((goal) => {
        const area = AREAS.find((item) => item.label === goal.area) || AREAS[5];
        const AreaIcon = area.icon;
        return <article key={goal.id} className="rounded-2xl border border-stone-200/80 bg-white p-5 shadow-[0_5px_20px_rgba(31,44,32,.025)] dark:border-[#303b31] dark:bg-[#1e281f]">
          <div className="mb-5 flex items-center justify-between gap-2"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-semibold ${area.color}`}><AreaIcon size={12} />{goal.area}</span><div className="flex items-center gap-2"><span className="text-[10px] text-stone-400">{goal.priority} priority</span><button onClick={() => onDelete(goal.id)} className="grid h-7 w-7 place-items-center rounded-lg text-stone-300 hover:bg-rose-50 hover:text-rose-600 dark:text-stone-600 dark:hover:bg-rose-950/40" aria-label="Delete goal"><Trash2 size={13} /></button></div></div>
          <h3 className="text-[15px] font-bold leading-6 text-stone-900 dark:text-stone-100">{goal.title}</h3><p className="mt-2 min-h-10 text-xs leading-5 text-stone-500 dark:text-stone-400">{goal.note || "Keep moving forward, one step at a time."}</p>
          <div className="mt-5 flex items-center justify-between text-[10px] text-stone-400"><span className="flex items-center gap-1"><CalendarDays size={12} />{formatTarget(goal.date)}</span><strong className="text-stone-600 dark:text-stone-300">{goal.progress || 0}%</strong></div><div className="mt-2"><ProgressBar value={goal.progress} /></div>
          <div className="mt-4 flex gap-2"><Button className="flex-1" onClick={() => onProgress(goal.id)} disabled={(goal.progress || 0) >= 100}><Plus size={13} /> Progress</Button><Button variant="ghost" onClick={() => onEdit(goal)}><MoreHorizontal size={17} /> Edit</Button></div>
        </article>;
      })}</div> : <EmptyState icon={Target} title={filter === "All" ? "No goals yet" : `No ${filter.toLowerCase()} goals`} description="Write down something you want to work towards. Give it a name, a reason and a date." action={<Button variant="primary" onClick={onCreate}><Plus size={15} /> Create your first goal</Button>} />}
    </>
  );
}

function TodayPage({ tasks, habits, onAddTask, onToggleTask, onDeleteTask, onAddHabit, onToggleHabit, onDeleteHabit }) {
  const [taskText, setTaskText] = useState("");
  const [habitText, setHabitText] = useState("");
  const completed = tasks.filter((task) => task.done).length;
  return (
    <>
      <SectionHeading eyebrow="SHOW UP FOR YOURSELF" title="Daily actions" description="Consistency beats intensity. Aaj kya complete karna hai?" />
      <section className="mb-4 rounded-2xl border border-stone-200/80 bg-white p-5 dark:border-[#303b31] dark:bg-[#1e281f]">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">Today's checklist</h2><p className="mt-1 text-[11px] text-stone-400">{formatDate()}</p></div><span className="rounded-full bg-[#edf3eb] px-3 py-1.5 text-[10px] font-bold text-[#49674d] dark:bg-[#2c3c2e] dark:text-[#b4cbaa]">{completed} / {tasks.length} done</span></div>
        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-stone-100 dark:bg-[#303c32]"><div className="h-full rounded-full bg-[#6f8c6f] transition-all dark:bg-[#a4c29e]" style={{ width: tasks.length ? `${completed / tasks.length * 100}%` : "0%" }} /></div>
        {tasks.length ? tasks.map((task) => <TaskRow key={task.id} task={task} onToggle={onToggleTask} onDelete={onDeleteTask} />) : <EmptyState icon={CheckCheck} title="Nothing on your list" description="Start with one practical action. Small is good." />}
        <form onSubmit={(e) => { e.preventDefault(); if (taskText.trim()) { onAddTask(taskText); setTaskText(""); } }} className="mt-3 flex gap-2"><input value={taskText} onChange={(e) => setTaskText(e.target.value)} maxLength={120} required placeholder="Add a small action..." className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-xs outline-none focus:border-[#8da58d] dark:border-[#354238] dark:bg-[#19221b] dark:text-stone-100" /><Button type="submit" variant="primary"><Plus size={15} /> Add</Button></form>
      </section>
      <section className="rounded-2xl border border-stone-200/80 bg-white p-5 dark:border-[#303b31] dark:bg-[#1e281f]">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">Daily habits</h2><p className="mt-1 text-[11px] text-stone-400">Your repeatable basics</p></div><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#edf3eb] text-[#58745b] dark:bg-[#2c3d2e] dark:text-[#b2c9ac]"><Zap size={16} /></span></div>
        <div className="space-y-2">{habits.length ? habits.map((habit) => <div key={habit.id} className="group flex items-center gap-3 rounded-xl border border-stone-100 px-3 py-3 dark:border-[#303b31]"><button onClick={() => onToggleHabit(habit.id)} className={`grid h-[19px] w-[19px] place-items-center rounded-md border ${habit.completedOn === TODAY() ? "border-[#58775b] bg-[#58775b] text-white dark:border-[#a7c4a0] dark:bg-[#a7c4a0] dark:text-[#1b281d]" : "border-stone-300 text-transparent dark:border-[#566458]"}`}><Check size={12} strokeWidth={3} /></button><span className={`flex-1 text-xs font-medium ${habit.completedOn === TODAY() ? "text-stone-400 line-through" : "text-stone-700 dark:text-stone-200"}`}>{habit.name}</span><span className="text-[10px] text-stone-400">{habit.completedOn === TODAY() ? "Done today" : "Daily"}</span><button onClick={() => onDeleteHabit(habit.id)} className="grid h-7 w-7 place-items-center text-stone-300 hover:text-rose-500 dark:text-stone-600" aria-label="Delete habit"><Trash2 size={13} /></button></div>) : <p className="rounded-xl bg-stone-50 px-4 py-5 text-center text-xs text-stone-400 dark:bg-[#19221b]">No daily habits yet. Add one repeatable habit below.</p>}</div>
        <form onSubmit={(e) => { e.preventDefault(); if (habitText.trim()) { onAddHabit(habitText); setHabitText(""); } }} className="mt-3 flex gap-2"><input value={habitText} onChange={(e) => setHabitText(e.target.value)} maxLength={70} required placeholder="e.g. 20 min learning" className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3 py-3 text-xs outline-none focus:border-[#8da58d] dark:border-[#354238] dark:bg-[#19221b] dark:text-stone-100" /><Button type="submit"><Plus size={15} /> Add habit</Button></form>
      </section>
    </>
  );
}

function NotesPage({ notes, onAdd, onDelete }) {
  return (
    <>
      <SectionHeading eyebrow="CLEAR YOUR MIND" title="Notes" description="Ideas, reminders and thoughts — sab ek jagah." action={<Button variant="primary" onClick={onAdd}><Plus size={16} /> New note</Button>} />
      {notes.length ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{[...notes].sort((a,b) => b.updatedAt - a.updatedAt).map((note) => <article key={note.id} className="flex min-h-44 flex-col rounded-2xl border border-stone-200/80 bg-white p-5 shadow-[0_5px_20px_rgba(31,44,32,.025)] dark:border-[#303b31] dark:bg-[#1e281f]"><div className="mb-3 flex items-start justify-between gap-3"><h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">{note.title}</h3><button onClick={() => onDelete(note.id)} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-stone-300 hover:bg-rose-50 hover:text-rose-600 dark:text-stone-600 dark:hover:bg-rose-950/40" aria-label="Delete note"><Trash2 size={13} /></button></div><p className="flex-1 whitespace-pre-wrap break-words text-xs leading-6 text-stone-500 dark:text-stone-400">{note.body}</p><p className="mt-5 flex items-center gap-1.5 text-[10px] text-stone-400"><Clock3 size={12} />{formatDate(new Date(note.updatedAt), { day: "numeric", month: "short" })}</p></article>)}</div> : <EmptyState icon={StickyNote} title="Your page is clear" description="Save a thought before it slips away. Your notes stay on this device." action={<Button variant="primary" onClick={onAdd}><Plus size={15} /> Write a note</Button>} />}
    </>
  );
}

function SettingsPage({ theme, onTheme, onExport, onImport, onClear, installAvailable, onInstall }) {
  return (
    <>
      <SectionHeading eyebrow="YOUR DATA, YOUR CONTROL" title="Settings & backup" description="Choose your look and keep a safe copy of your information." />
      <section className="max-w-3xl rounded-2xl border border-stone-200/80 bg-white p-5 dark:border-[#303b31] dark:bg-[#1e281f] sm:p-6">
        <div className="flex items-center justify-between gap-4 border-b border-stone-100 py-4 first:pt-0 dark:border-[#303b31]"><div><h3 className="text-xs font-bold text-stone-800 dark:text-stone-100">Appearance</h3><p className="mt-1 text-[11px] text-stone-400">Follow your device or choose a theme.</p></div><select value={theme} onChange={(e) => onTheme(e.target.value)} className="w-28 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2.5 text-xs text-stone-700 outline-none dark:border-[#354238] dark:bg-[#19221b] dark:text-stone-200"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></div>
        <SettingRow title="Export backup" description="Download goals, actions, habits and notes as a JSON file." action={<Button variant="primary" onClick={onExport}><ArrowDownToLine size={14} /> Export JSON</Button>} />
        <SettingRow title="Import backup" description="Restore a previous LifeOS JSON backup. Existing local data will be replaced." action={<Button onClick={onImport}><Upload size={14} /> Choose file</Button>} />
        <SettingRow title="Install LifeOS" description="Add LifeOS to your device Home Screen for an app-like experience." action={<Button onClick={onInstall}><Cloud size={14} /> {installAvailable ? "Install app" : "Install guide"}</Button>} />
        <SettingRow title="Storage" description="Saved only in this browser on this device. Cloud sync is not enabled in this version." action={<span className="rounded-full bg-[#edf3eb] px-3 py-1.5 text-[10px] font-bold text-[#49674d] dark:bg-[#2c3c2e] dark:text-[#b4cbaa]">Local only</span>} />
        <div className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-xs font-bold text-rose-700 dark:text-rose-300">Clear all data</h3><p className="mt-1 max-w-md text-[11px] leading-5 text-stone-400">Delete all LifeOS information stored in this browser. Export a backup first.</p></div><Button variant="danger" onClick={onClear}><Trash2 size={14} /> Clear data</Button></div>
      </section>
      <div className="mt-4 flex max-w-3xl items-start gap-3 rounded-2xl bg-[#edf3eb] p-4 text-[#4d694f] dark:bg-[#28382a] dark:text-[#c0d4b9]"><CircleHelp size={17} className="mt-0.5 shrink-0" /><p className="text-[11px] leading-5">Your goals and notes are stored locally. Clearing browser data or changing devices can remove access to them. Export a JSON backup regularly.</p></div>
    </>
  );
}

function SettingRow({ title, description, action }) {
  return <div className="flex flex-col gap-3 border-b border-stone-100 py-4 dark:border-[#303b31] sm:flex-row sm:items-center sm:justify-between"><div><h3 className="text-xs font-bold text-stone-800 dark:text-stone-100">{title}</h3><p className="mt-1 max-w-md text-[11px] leading-5 text-stone-400">{description}</p></div><div className="shrink-0">{action}</div></div>;
}

function Modal({ title, eyebrow, onClose, children }) {
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-950/45 p-0 backdrop-blur-[3px] sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div role="dialog" aria-modal="true" aria-labelledby="modal-title" className="max-h-[92dvh] w-full overflow-y-auto rounded-t-[26px] border border-stone-200 bg-white p-5 shadow-2xl dark:border-[#39463b] dark:bg-[#1e281f] sm:max-w-lg sm:rounded-[24px] sm:p-6"><div className="mb-5 flex items-start justify-between"><div><p className="text-[9px] font-bold tracking-[.2em] text-[#648168] dark:text-[#a8c3a5]">{eyebrow}</p><h2 id="modal-title" className="mt-1.5 text-xl font-extrabold tracking-tight text-stone-900 dark:text-stone-50">{title}</h2></div><button onClick={onClose} aria-label="Close dialog" className="grid h-9 w-9 place-items-center rounded-xl bg-stone-100 text-stone-500 hover:bg-stone-200 dark:bg-[#2b362c] dark:text-stone-300"><X size={17} /></button></div>{children}</div></div>;
}

const inputClass = "w-full rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-3 text-xs text-stone-800 outline-none transition placeholder:text-stone-400 focus:border-[#8da58d] focus:bg-white dark:border-[#354238] dark:bg-[#19221b] dark:text-stone-100 dark:focus:border-[#829f81] dark:focus:bg-[#202a22]";
const labelClass = "mb-1.5 block text-[11px] font-semibold text-stone-600 dark:text-stone-300";

function GoalForm({ initial, onSave, onClose }) {
  const [form, setForm] = useState(() => initial || { title: "", area: "Career", priority: "Medium", date: "", note: "" });
  const update = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  return <Modal title={initial ? "Edit goal" : "Add a goal"} eyebrow="MAKE IT REAL" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave(form); }} className="space-y-4">
    <div><label className={labelClass}>Goal name</label><input className={inputClass} value={form.title} onChange={(e) => update("title", e.target.value)} maxLength={90} required autoFocus placeholder="e.g. Become a stronger frontend developer" /></div>
    <div className="grid grid-cols-2 gap-3"><div><label className={labelClass}>Area</label><select className={inputClass} value={form.area} onChange={(e) => update("area", e.target.value)}>{AREAS.map((area) => <option key={area.label}>{area.label}</option>)}</select></div><div><label className={labelClass}>Priority</label><select className={inputClass} value={form.priority} onChange={(e) => update("priority", e.target.value)}>{["High", "Medium", "Low"].map((priority) => <option key={priority}>{priority}</option>)}</select></div></div>
    <div><label className={labelClass}>Target date</label><input className={inputClass} type="date" value={form.date} onChange={(e) => update("date", e.target.value)} /></div>
    <div><label className={labelClass}>Why does this matter?</label><textarea className={`${inputClass} resize-y`} rows={3} maxLength={500} value={form.note} onChange={(e) => update("note", e.target.value)} placeholder="Write the reason that will keep you going..." /></div>
    <div className="flex justify-end gap-2 pt-1"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary"><Check size={15} /> Save goal</Button></div>
  </form></Modal>;
}

function NoteForm({ onSave, onClose }) {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  return <Modal title="Add a note" eyebrow="CAPTURE THE THOUGHT" onClose={onClose}><form onSubmit={(e) => { e.preventDefault(); onSave({ title, body }); }} className="space-y-4">
    <div><label className={labelClass}>Title</label><input autoFocus required maxLength={90} className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A thought to remember" /></div>
    <div><label className={labelClass}>Your note</label><textarea required maxLength={5000} rows={6} className={`${inputClass} resize-y`} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write freely..." /></div>
    <div className="flex justify-end gap-2"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary"><Check size={15} /> Save note</Button></div>
  </form></Modal>;
}

export default function App() {
  const [data, setData] = useState(safeLoad);
  const [theme, setTheme] = useState(() => safeLoad().theme || "system");
  const [view, setView] = useState("home");
  const [goalModal, setGoalModal] = useState(null);
  const [noteModal, setNoteModal] = useState(false);
  const [toast, setToast] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const importRef = useRef(null);
  const toastTimer = useRef(null);

  const tasksToday = useMemo(() => data.tasks.filter((task) => task.date === TODAY()), [data.tasks]);
  const activeGoals = data.goals.filter((goal) => !goal.done).length;

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, theme })); }
    catch { notify("Storage is full or unavailable. Export a backup."); }
  }, [data, theme]);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => root.classList.toggle("dark", theme === "dark" || (theme === "system" && media.matches));
    apply();
    media.addEventListener?.("change", apply);
    return () => media.removeEventListener?.("change", apply);
  }, [theme]);

  useEffect(() => {
    const handler = (event) => { event.preventDefault(); setInstallPrompt(event); };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !location.protocol.startsWith("http")) return;
    window.addEventListener("load", () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error) => console.warn("Service worker registration failed:", error)));
  }, []);

  function notify(message) {
    setToast(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2400);
  }
  function navigate(next) { setView(next); setMobileMenu(false); window.scrollTo({ top: 0, behavior: "smooth" }); }
  function addTask(text) { setData((prev) => ({ ...prev, tasks: [...prev.tasks, { id: makeId(), text: text.trim(), date: TODAY(), done: false }] })); notify("Action added."); }
  function toggleTask(id) { setData((prev) => ({ ...prev, tasks: prev.tasks.map((task) => task.id === id ? { ...task, done: !task.done } : task) })); }
  function deleteTask(id) { setData((prev) => ({ ...prev, tasks: prev.tasks.filter((task) => task.id !== id) })); }
  function saveGoal(form) {
    setData((prev) => {
      const existing = prev.goals.find((goal) => goal.id === form.id);
      const nextGoal = { ...form, id: form.id || makeId(), progress: existing?.progress || 0, done: (existing?.progress || 0) >= 100 };
      return { ...prev, goals: existing ? prev.goals.map((goal) => goal.id === form.id ? nextGoal : goal) : [nextGoal, ...prev.goals] };
    });
    setGoalModal(null); notify(form.id ? "Goal updated." : "Goal saved.");
  }
  function progressGoal(id) {
    setData((prev) => ({ ...prev, goals: prev.goals.map((goal) => {
      if (goal.id !== id) return goal;
      const progress = Math.min(100, (Number(goal.progress) || 0) + 10);
      return { ...goal, progress, done: progress >= 100 };
    }) }));
    notify("Progress updated.");
  }
  function deleteGoal(id) {
    if (!window.confirm("Delete this goal?")) return;
    setData((prev) => ({ ...prev, goals: prev.goals.filter((goal) => goal.id !== id) }));
  }
  function saveNote(note) {
    setData((prev) => ({ ...prev, notes: [{ ...note, id: makeId(), updatedAt: Date.now() }, ...prev.notes] }));
    setNoteModal(false); notify("Note saved.");
  }
  function deleteNote(id) {
    if (!window.confirm("Delete this note?")) return;
    setData((prev) => ({ ...prev, notes: prev.notes.filter((note) => note.id !== id) }));
  }
  function addHabit(name) {
    setData((prev) => ({ ...prev, habits: [...prev.habits, { id: makeId(), name: name.trim(), completedOn: "" }] }));
    notify("Habit added.");
  }
  function toggleHabit(id) {
    setData((prev) => ({ ...prev, habits: prev.habits.map((habit) => habit.id === id ? { ...habit, completedOn: habit.completedOn === TODAY() ? "" : TODAY() } : habit) }));
  }
  function deleteHabit(id) { setData((prev) => ({ ...prev, habits: prev.habits.filter((habit) => habit.id !== id) })); }
  function exportBackup() {
    const payload = { app: "LifeOS", version: 2, exportedAt: new Date().toISOString(), data: { ...data, theme } };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = `lifeos-backup-${TODAY()}.json`; anchor.click(); URL.revokeObjectURL(url); notify("Backup downloaded.");
  }
  function importBackup(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        const restored = parsed.data || parsed;
        if (![restored.goals, restored.tasks, restored.notes].every(Array.isArray)) throw new Error("Invalid backup");
        if (!window.confirm("Importing will replace the data currently in this browser. Continue?")) return;
        setData({ ...emptyData, ...restored });
        if (["system", "light", "dark"].includes(restored.theme)) setTheme(restored.theme);
        notify("Backup restored.");
      } catch { notify("That file is not a valid LifeOS backup."); }
      finally { event.target.value = ""; }
    };
    reader.readAsText(file);
  }
  function clearData() {
    if (!window.confirm("Delete all LifeOS data from this browser? Export a backup first if you may need it.")) return;
    setData({ ...emptyData }); setTheme("system"); notify("All local data cleared.");
  }
  async function installApp() {
    if (installPrompt) {
      installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
      return;
    }
    notify("iPhone: open this site in Safari → Share → Add to Home Screen.");
  }

  return (
    <div className="min-h-screen bg-[#f6f7f4] text-stone-900 dark:bg-[#171e18] dark:text-stone-100">
      <Sidebar view={view} onNavigate={navigate} activeGoals={activeGoals} completedToday={tasksToday.filter((task) => task.done).length} />
      <div className="min-h-screen lg:pl-[252px]">
        <Topbar view={view} theme={theme} onThemeToggle={() => setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark")} onNavigate={navigate} onMenu={() => setMobileMenu((prev) => !prev)} />
        {mobileMenu && <div className="fixed inset-0 z-40 bg-stone-950/40 lg:hidden" onClick={() => setMobileMenu(false)}><aside className="h-full w-[min(82vw,290px)] bg-white p-5 dark:bg-[#1c251e]" onClick={(e) => e.stopPropagation()}><div className="mb-7 flex items-center justify-between"><strong className="text-lg">LifeOS</strong><button onClick={() => setMobileMenu(false)} aria-label="Close menu"><X size={19} /></button></div>{[...NAVIGATION, { id: "settings", label: "Settings", icon: Settings2 }].map(({ id, label, icon: Icon }) => <button key={id} onClick={() => navigate(id)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-[#29352b]"><Icon size={18} />{label}</button>)}</aside></div>}
        <main className="mx-auto max-w-[1320px] px-4 pb-28 pt-7 sm:px-7 sm:pt-9 lg:px-10 lg:pb-12">
          {view === "home" && <Dashboard data={data} onNavigate={navigate} onAddGoal={() => setGoalModal({})} onAddTask={addTask} onToggleTask={toggleTask} onDeleteTask={deleteTask} />}
          {view === "goals" && <GoalsPage goals={data.goals} onCreate={() => setGoalModal({})} onEdit={(goal) => setGoalModal({ ...goal })} onDelete={deleteGoal} onProgress={progressGoal} />}
          {view === "today" && <TodayPage tasks={tasksToday} habits={data.habits} onAddTask={addTask} onToggleTask={toggleTask} onDeleteTask={deleteTask} onAddHabit={addHabit} onToggleHabit={toggleHabit} onDeleteHabit={deleteHabit} />}
          {view === "notes" && <NotesPage notes={data.notes} onAdd={() => setNoteModal(true)} onDelete={deleteNote} />}
          {view === "settings" && <SettingsPage theme={theme} onTheme={setTheme} onExport={exportBackup} onImport={() => importRef.current?.click()} onClear={clearData} installAvailable={Boolean(installPrompt)} onInstall={installApp} />}
        </main>
      </div>
      <MobileNav view={view} onNavigate={navigate} />
      {goalModal && <GoalForm key={goalModal.id || "new-goal"} initial={goalModal.id ? goalModal : null} onSave={saveGoal} onClose={() => setGoalModal(null)} />}
      {noteModal && <NoteForm onSave={saveNote} onClose={() => setNoteModal(false)} />}
      <input ref={importRef} type="file" accept="application/json,.json" className="hidden" onChange={importBackup} />
      {toast && <div role="status" aria-live="polite" className="safe-bottom fixed bottom-20 left-1/2 z-[60] -translate-x-1/2 rounded-xl bg-stone-900 px-4 py-3 text-xs font-medium text-white shadow-xl dark:bg-stone-100 dark:text-stone-900 lg:bottom-6">{toast}</div>}
    </div>
  );
}