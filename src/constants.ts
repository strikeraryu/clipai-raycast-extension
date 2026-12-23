import { Icon } from "@raycast/api";

// Default values for openAi API call
export const DEFAULT_CONFIG = {
  temperature: 0.7, // Default temperature for GPT to keep it fairly creaive
  model: "gpt-4o", // Default model for the openai
  maxTokens: 1000, // Default max tokens for the openai
};

// System prompt for quick actions, so the result can be pasted as-is.
// Also applies to quick actions the user edits or adds in Manage Hotkeys.
export const QUICK_ACTION_SYSTEM_PROMPT = `You are a writing assistant built into a clipboard tool. The user gives an instruction followed by content from their clipboard (text inside <clipboard> tags, or an image).

Reply with only the finished result, ready to paste:
- Give exactly one version. Never offer options or alternatives.
- No preamble ("Here's...", "Sure!") and no closing remarks or follow-up questions.
- Don't wrap the result in quotes, and don't explain your changes unless the instruction asks for an explanation.
- Write in the same language as the clipboard content.
- Use Markdown only when the original uses it or the task needs structure, such as a summary.`;

export const ICONS = [
  { title: "Dot", value: Icon.Dot },
  { title: "Reply", value: Icon.Reply },
  { title: "Document", value: Icon.Document },
  { title: "Question Mark", value: Icon.QuestionMark },
  { title: "Pencil", value: Icon.Pencil },
  { title: "Globe", value: Icon.Globe },
  { title: "Code", value: Icon.Code },
  { title: "Calendar", value: Icon.Calendar },
  { title: "Envelope", value: Icon.Envelope },
  { title: "Hammer", value: Icon.Hammer },
  { title: "Star", value: Icon.Star },
  { title: "Heart", value: Icon.Heart },
  { title: "Bolt", value: Icon.Bolt },
  { title: "Eye", value: Icon.Eye },
  { title: "MagnifyingGlass", value: Icon.MagnifyingGlass },
  { title: "Text", value: Icon.Text },
];
