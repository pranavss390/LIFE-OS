import {
  Activity,
  BookMarked,
  BookOpen,
  Brain,
  CalendarClock,
  CalendarCheck,
  CalendarRange,
  ClipboardCheck,
  Award,
  Droplets,
  Dumbbell,
  Feather,
  NotebookPen,
  Gauge,
  Gavel,
  Layers,
  LayoutDashboard,
  Mail,
  Library,
  ListChecks,
  BellRing,
  Scale,
  Settings2,
  Skull,
  Sprout,
  Timer,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { LibraryScene, PalaestraScene, StillWaterScene, StudyScene } from "@/components/art/Scenes";
import { Overview } from "@/components/command/Overview";
import { PriorityTasks } from "@/components/command/PriorityTasks";
import { QuickCapture } from "@/components/command/QuickCapture";
import { Reminders } from "@/components/command/Reminders";
import { Plan } from "@/components/command/Plan";
import { Progress } from "@/components/command/Progress";
import { CollegeMail } from "@/components/command/CollegeMail";
import { CaseBriefs } from "@/components/studies/CaseBriefs";
import { Citations } from "@/components/studies/Citations";
import { Flashcards } from "@/components/studies/Flashcards";
import { PomodoroHub } from "@/components/studies/PomodoroHub";
import { ReadingList } from "@/components/studies/ReadingList";
import { Classes } from "@/components/studies/Classes";
import { Attendance } from "@/components/studies/Attendance";
import { TermPlanner } from "@/components/command/TermPlanner";
import { Habits, Hydration } from "@/components/health/Habits";
import { Metrics } from "@/components/health/Metrics";
import { TrainingRecords } from "@/components/health/TrainingRecords";
import { WorkoutLog } from "@/components/health/WorkoutLog";
import { CheckIns } from "@/components/mind/CheckIn";
import { Journal } from "@/components/mind/Journal";
import { Meditation } from "@/components/mind/Meditation";
import { MeditationHistory } from "@/components/mind/MeditationHistory";
import { MementoMori } from "@/components/mind/MementoMori";
import { QUOTES, type QuoteT } from "./quotes";
import { NotesApp } from "@/components/notes/NotesApp";
import { CommandSettings } from "@/components/settings/CommandSettings";
import { StudiesSettings } from "@/components/settings/StudiesSettings";
import { HealthSettings, MindSettings, NotesSettings } from "@/components/settings/OtherSettings";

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
  scene: string;
  icon: LucideIcon;
  Art: () => React.JSX.Element;
  quotes: QuoteT[];
  modules: Module[];
  /** Full-width workspace instead of a hero and section tabs */
  workspace?: boolean;
}

const narrow = (C: () => React.JSX.Element) =>
  function Narrow() {
    return (
      <div className="mx-auto max-w-3xl">
        <C />
      </div>
    );
  };

const pair = (A: () => React.JSX.Element, B: () => React.JSX.Element, cols = "xl:grid-cols-[1.5fr_1fr]") =>
  function Pair() {
    return (
      <div className={`grid items-start gap-6 ${cols}`}>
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
    scene: "The study at night",
    icon: LayoutDashboard,
    Art: StudyScene,
    quotes: QUOTES.command,
    modules: [
      { id: "overview", label: "Overview", icon: LayoutDashboard, blurb: "Every chapter of today, at a glance.", Component: Overview },
      { id: "schedule", label: "Schedule", icon: CalendarClock, blurb: "Any single day hour by hour, or the whole week with its dates. Upload your class timetable and let the AI fill the week.", Component: Plan },
      { id: "progress", label: "Record", icon: Award, blurb: "What you actually did — today, and across the week.", Component: Progress },
      { id: "priorities", label: "Priorities", icon: ListChecks, blurb: "A first, B if time allows, C only when the rest is done.", Component: narrow(PriorityTasks) },
      { id: "mail", label: "College Mail", icon: Mail, blurb: "Your college inbox, summarised, with the schedule changes it asks for.", Component: CollegeMail },
      { id: "notes", label: "Commonplace", icon: Feather, blurb: "Catch the thought before it escapes.", Component: QuickCapture },
      { id: "reminders", label: "Reminders", icon: BellRing, blurb: "Alerts, emails and webhooks, as early as you like.", Component: narrow(Reminders), pro: true },
      { id: "settings", label: "Settings", icon: Settings2, blurb: "Edition, AI keys, reminders, college mail and your data, for all of Sepra.", Component: CommandSettings, settings: true },
    ],
  },
  {
    id: "studies",
    short: "Studies",
    numeral: "II",
    title: "Studies & Legal Scholarship",
    scene: "The reading room",
    icon: Scale,
    Art: LibraryScene,
    quotes: QUOTES.studies,
    modules: [
      { id: "classes", label: "Classes", icon: CalendarCheck, blurb: "Your weekly timetable, the next class, and what happened in every one.", Component: Classes },
      { id: "attendance", label: "Attendance", icon: ClipboardCheck, blurb: "Every course against the requirement, what you can miss, and a one-tap DigiCampus sync.", Component: Attendance },
      { id: "briefs", label: "Case Briefs", icon: Gavel, blurb: "Facts, issue, holding, reasoning — the discipline of the brief.", Component: CaseBriefs },
      { id: "reading", label: "Reading List", icon: BookOpen, blurb: "Casebooks, treatises and articles, page by page.", Component: ReadingList },
      { id: "flashcards", label: "Flashcards", icon: Layers, blurb: "Recite until doctrine becomes reflex.", Component: Flashcards, pro: true },
      { id: "citations", label: "Authorities", icon: Library, blurb: "Your private repository of citations and why they matter.", Component: narrow(Citations), pro: true },
      { id: "focus", label: "Pomodoro", icon: Timer, blurb: "Twenty-five minutes of undivided attention — alone, or together in a study room.", Component: PomodoroHub, pro: true },
      { id: "term", label: "Term", icon: CalendarRange, blurb: "The trimester at a glance: classes, exams, the break after, and the dates to keep.", Component: TermPlanner },
      { id: "settings", label: "Settings", icon: Settings2, blurb: "How terms work at your college, this term's dates, attendance, DigiCampus and the Pomodoro.", Component: StudiesSettings, settings: true },
    ],
  },
  {
    id: "notes",
    short: "Notes",
    numeral: "III",
    title: "Notes",
    scene: "The commonplace book",
    icon: NotebookPen,
    Art: LibraryScene,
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
    scene: "The palaestra at dawn",
    icon: Dumbbell,
    Art: PalaestraScene,
    quotes: QUOTES.health,
    modules: [
      { id: "training", label: "Training", icon: Dumbbell, blurb: "Plan the split, log the lifts, watch the numbers climb.", Component: pair(WorkoutLog, TrainingRecords) },
      { id: "disciplines", label: "Disciplines", icon: Sprout, blurb: "Small daily rules, kept without negotiation.", Component: narrow(Habits), pro: true },
      { id: "hydration", label: "Hydration", icon: Droplets, blurb: "Two litres, one glass at a time.", Component: narrow(Hydration) },
      { id: "metrics", label: "Metrics", icon: Activity, blurb: "Weight, composition, heart and sleep over time.", Component: narrow(Metrics), pro: true },
      { id: "settings", label: "Settings", icon: Settings2, blurb: "Your hydration goal.", Component: HealthSettings, settings: true },
    ],
  },
  {
    id: "mind",
    short: "Mind",
    numeral: "V",
    title: "Mind & Meditation",
    scene: "Still water",
    icon: Brain,
    Art: StillWaterScene,
    quotes: QUOTES.mind,
    modules: [
      { id: "meditate", label: "Meditate", icon: Wind, blurb: "Breathe with the orb; let the room fall away.", Component: pair(Meditation, MeditationHistory, "2xl:grid-cols-[1.6fr_1fr]") },
      { id: "journal", label: "Stoic Journal", icon: BookMarked, blurb: "Morning intention, evening review.", Component: narrow(Journal) },
      { id: "checkin", label: "Check-in", icon: Gauge, blurb: "Name the weather inside.", Component: narrow(CheckIns), pro: true },
      { id: "memento", label: "Memento Mori", icon: Skull, blurb: "Your life in weeks — a reason to spend this one well.", Component: MementoMori, pro: true },
      { id: "settings", label: "Settings", icon: Settings2, blurb: "Where each meditation starts, and the span for Memento Mori.", Component: MindSettings, settings: true },
    ],
  },
];
