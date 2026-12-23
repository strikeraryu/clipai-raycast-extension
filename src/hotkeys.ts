import { Icon } from "@raycast/api";
import type { HotKey } from "./types";

export const DEFAULT_HOTKEYS: HotKey[] = [
  {
    id: "professional-reply",
    title: "Professional Reply",
    subtitle: "Generate a professional reply",
    prompt: "Write a professional, concise reply to this message. Match the tone of the conversation.",
    icon: Icon.Reply,
  },
  {
    id: "casual-reply",
    title: "Casual Reply",
    subtitle: "Generate a casual reply",
    prompt: "Write a casual, concise reply to this message. Match the tone of the conversation.",
    icon: Icon.Reply,
  },
  {
    id: "email",
    title: "Email",
    subtitle: "Create an email",
    prompt:
      'Turn this into a complete email. Start with "Subject: " and a subject line, then a blank line, then the body.',
    icon: Icon.Envelope,
  },
  {
    id: "summarize",
    title: "Summarize",
    subtitle: "Create a brief summary",
    prompt:
      "Summarize this clearly and concisely. Use a few sentences, or short bullet points if the content covers several topics.",
    icon: Icon.Document,
  },
  {
    id: "explain",
    title: "Explain",
    subtitle: "Explain in simple terms",
    prompt: "Explain this in simple, easy-to-understand terms.",
    icon: Icon.QuestionMark,
  },
  {
    id: "improve",
    title: "Improve Writing",
    subtitle: "Enhance grammar and style",
    prompt: "Rewrite this with better grammar, style and clarity. Keep its meaning, tone and format.",
    icon: Icon.Pencil,
  },
];
