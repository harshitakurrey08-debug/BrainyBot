import {
  BarChart3,
  BookMarked,
  FileText,
  Home,
  Layers,
  ListChecks,
  MessageSquare,
  NotebookPen,
  Palette,
  Settings,
  Sparkles,
  UserCircle2,
} from "lucide-react";

export const NAV_GROUPS = [
  {
    label: "WORKSPACE",
    items: [
      { label: "Dashboard", path: "/dashboard", icon: Home },
      { label: "AI Study Workspace", path: "/workspace", icon: Sparkles },
      { label: "Ask BrainyBot", path: "/ask", icon: MessageSquare },
    ],
  },
  {
    label: "LEARNING TOOLS",
    items: [
      { label: "Summarizer", path: "/tools/summarizer", icon: FileText },
      { label: "AI Notes", path: "/tools/notes", icon: NotebookPen },
      { label: "Flashcards", path: "/tools/flashcards", icon: Layers },
      { label: "Quiz Studio", path: "/tools/quiz", icon: ListChecks },
    ],
  },
  {
    label: "MY LEARNING",
    items: [
      { label: "Study Library", path: "/library", icon: BookMarked },
      { label: "Learning Analytics", path: "/analytics", icon: BarChart3 },
    ],
  },
  {
    label: "PREFERENCES",
    items: [
      { label: "Appearance Studio", path: "/appearance", icon: Palette },
      { label: "Settings", path: "/settings", icon: Settings },
      { label: "My Profile", path: "/profile", icon: UserCircle2 },
    ],
  },
];
