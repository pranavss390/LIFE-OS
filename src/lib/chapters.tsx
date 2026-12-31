import {
  Activity,
  BookMarked,
  BookOpen,
  Brain,
  CalendarClock,
  CalendarCheck,
  CalendarRange,
  ChefHat,
  ClipboardCheck,
  Dumbbell,
  NotebookPen,
  Gauge,
  Gavel,
  Layers,
  LayoutDashboard,
  Mail,
  ListChecks,
  Scale,
  Settings2,
  Skull,
  Sprout,
  Timer,
  Wind,
  type LucideIcon,
} from "lucide-react";
import type { SceneName } from "@/components/layout/front/PressPicture";
import { lazySection } from "./lazySection";
import { QUOTES, type QuoteT } from "./quotes";

const Overview = lazySection(() => import("@/components/command/Overview"), (m) => m.Overview);
const PrioritiesPage = lazySection(() => import("@/components/command/PrioritiesPage"), (m) => m.PrioritiesPage);
const Plan = lazySection(() => import("@/components/command/Plan"), (m) => m.Plan);
const CollegeMail = lazySection(() => import("@/components/command/CollegeMail"), (m) => m.CollegeMail);
const CaseBriefs = lazySection(() => import("@/components/studies/CaseBriefs"), (m) => m.CaseBriefs);
const Flashcards = lazySection(() => import("@/components/studies/Flashcards"), (m) => m.Flashcards);
const PomodoroHub = lazySection(() => import("@/components/studies/PomodoroHub"), (m) => m.PomodoroHub);
const ReadingList = lazySection(() => import("@/components/studies/ReadingList"), (m) => m.ReadingList);
const Classes = lazySection(() => import("@/components/studies/Classes"), (m) => m.Classes);
const Attendance = lazySection(() => import("@/components/studies/Attendance"), (m) => m.Attendance);
const TermPlanner = lazySection(() => import("@/components/command/TermPlanner"), (m) => m.TermPlanner);
const Daily = lazySection(() => import("@/components/health/Daily"), (m) => m.Daily);
const Recipes = lazySection(() => import("@/components/health/Recipes"), (m) => m.Recipes);
const Metrics = lazySection(() => import("@/components/health/Metrics"), (m) => m.Metrics);
const TrainingRecords = lazySection(() => import("@/components/health/TrainingRecords"), (m) => m.TrainingRecords);
const WorkoutLog = lazySection(() => import("@/components/health/WorkoutLog"), (m) => m.WorkoutLog);
const CheckIns = lazySection(() => import("@/components/mind/CheckIn"), (m) => m.CheckIns);
const Journal = lazySection(() => import("@/components/mind/Journal"), (m) => m.Journal);
const Meditation = lazySection(() => import("@/components/mind/Meditation"), (m) => m.Meditation);
const MeditationHistory = lazySection(() => import("@/components/mind/MeditationHistory"), (m) => m.MeditationHistory);
const MementoMori = lazySection(() => import("@/components/mind/MementoMori"), (m) => m.MementoMori);
const NotesApp = lazySection(() => import("@/components/notes/NotesApp"), (m) => m.NotesApp);
const CommandSettings = lazySection(() => import("@/components/settings/CommandSettings"), (m) => m.CommandSettings);
const StudiesSettings = lazySection(() => import("@/components/settings/StudiesSettings"), (m) => m.StudiesSettings);
const HealthSettings = lazySection(() => import("@/components/settings/OtherSettings"), (m) => m.HealthSettings);
const MindSettings = lazySection(() => import("@/components/settings/OtherSettings"), (m) => m.MindSettings);
const NotesSettings = lazySection(() => import("@/components/settings/OtherSettings"), (m) => m.NotesSettings);

export interface Module {
  id: string;
  label: string;
  icon: LucideIcon;
  blurb: string;
  Component: () => React.JSX.Element;
  /** Requires a Pro redeem code */
  pro?: boolean;
  /** The section's settings tab, kept last */
  settings?: boolean;
}

export interface Chapter {
  id: string;
  short: string;
  numeral: string;
  title: string;
  icon: LucideIcon;
  /** The picture it opens on */
  scene: SceneName;
  quotes: QuoteT[];
  modules: Module[];
  /** Full-width workspace instead of a hero and section tabs */
  workspace?: boolean;
}

const pair = (A: () => React.JSX.Element, B: () => React.JSX.Element, cols = "xl:grid-cols-[1.5fr_1fr]") =>
  function Pair() {
    return (
      <div className={`grid items-start gap-x-16 gap-y-14 ${cols}`}>
        <A />
        <B />
      </div>
    );
  };

export const CHAPTERS: Chapter[] = [
  {
    id: "command",
    short: "Command",
    numeral: "I",
    title: "Command Center",
    icon: LayoutDashboard,
    scene: "court",
    quotes: QUOTES.command,
    modules: [
      { id: "overview", label: "Overview", icon: LayoutDashboard, blurb: "Every chapter of today, at a glance.", Component: Overview },
      { id: "schedule", label: "Schedule", icon: CalendarClock, blurb: "Plan the day or the week, tick blocks off, and see where your time went.", Component: Plan },
      { id: "priorities", label: "Priorities", icon: ListChecks, blurb: "What comes first, what comes soon, and what can wait. Reminders sit alongside.", Component: PrioritiesPage },
      { id: "mail", label: "College Mail", icon: Mail, blurb: "Your college inbox, summarised, with the schedule changes it asks for.", Component: CollegeMail },
      { id: "settings", label: "Settings", icon: Settings2, blurb: "Edition, AI keys, reminders, college mail and your data, for all of Sepra.", Component: CommandSettings, settings: true },
    ],
  },
  {
    id: "studies",
    short: "Studies",
    numeral: "II",
    title: "Studies & Legal Scholarship",
    icon: Scale,
    scene: "books",
    quotes: QUOTES.studies,
    modules: [
      { id: "classes", label: "Classes", icon: CalendarCheck, blurb: "Your weekly timetable, the next class, and what happened in every one.", Component: Classes },
      { id: "attendance", label: "Attendance", icon: ClipboardCheck, blurb: "Every course against the requirement, what you can miss, and a one-tap DigiCampus sync.", Component: Attendance },
      { id: "briefs", label: "Cases & Authorities", icon: Gavel, blurb: "Your case briefs, and the citations worth keeping.", Component: CaseBriefs },
      { id: "reading", label: "Reading List", icon: BookOpen, blurb: "Casebooks, treatises and articles, page by page.", Component: ReadingList },
      { id: "flashcards", label: "Flashcards", icon: Layers, blurb: "Recite until doctrine becomes reflex.", Component: Flashcards, pro: true },
      { id: "focus", label: "Pomodoro", icon: Timer, blurb: "Twenty-five minutes of undivided attention, alone or together in a study room.", Component: PomodoroHub, pro: true },
      { id: "term", label: "Term", icon: CalendarRange, blurb: "The trimester at a glance: classes, exams, the break after, and the dates to keep.", Component: TermPlanner },
      { id: "settings", label: "Settings", icon: Settings2, blurb: "How terms work at your college, this term's dates, attendance, DigiCampus and the Pomodoro.", Component: StudiesSettings, settings: true },
    ],
  },
  {
    id: "notes",
    short: "Notes",
    numeral: "III",
    title: "Notes",
    icon: NotebookPen,
    scene: "note",
    quotes: QUOTES.notes,
    workspace: true,
    modules: [
      { id: "notebook", label: "Notebook", icon: NotebookPen, blurb: "Course by course, page by page.", Component: NotesApp },
      { id: "settings", label: "Settings", icon: Settings2, blurb: "How the notebook opens, and its shortcuts.", Component: NotesSettings, settings: true },
    ],
  },
  {
    id: "health",
    short: "Health",
    numeral: "IV",
    title: "Health & Training",
    icon: Dumbbell,
    scene: "bell",
    quotes: QUOTES.health,
    modules: [
      { id: "training", label: "Training", icon: Dumbbell, blurb: "Plan the split, log the lifts, watch the numbers climb.", Component: pair(WorkoutLog, TrainingRecords, "") },
      { id: "daily", label: "Daily", icon: Sprout, blurb: "Your disciplines and your water, ticked off in one place.", Component: Daily },
      { id: "recipes", label: "Recipes", icon: ChefHat, blurb: "Reels and posts you want to cook, turned into recipes you can follow.", Component: Recipes },
      { id: "metrics", label: "Metrics", icon: Activity, blurb: "Weight, composition, heart and sleep over time.", Component: Metrics, pro: true },
      { id: "settings", label: "Settings", icon: Settings2, blurb: "Your hydration goal.", Component: HealthSettings, settings: true },
    ],
  },
  {
    id: "mind",
    short: "Mind",
    numeral: "V",
    title: "Mind & Meditation",
    icon: Brain,
    scene: "bowl",
    quotes: QUOTES.mind,
    modules: [
      { id: "meditate", label: "Meditate", icon: Wind, blurb: "Breathe with the circle and let the room fall away.", Component: pair(Meditation, MeditationHistory, "") },
      { id: "journal", label: "Stoic Journal", icon: BookMarked, blurb: "Morning intention, evening review.", Component: Journal },
      { id: "checkin", label: "Check-in", icon: Gauge, blurb: "Name the weather inside.", Component: CheckIns, pro: true },
      { id: "memento", label: "Memento Mori", icon: Skull, blurb: "Your life in weeks, and a reason to spend this one well.", Component: MementoMori, pro: true },
      { id: "settings", label: "Settings", icon: Settings2, blurb: "Where each meditation starts, and the span for Memento Mori.", Component: MindSettings, settings: true },
    ],
  },
];
