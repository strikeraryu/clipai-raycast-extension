import { AISetupView } from "./components/ai-setup";

// "Setup AI" command: choose provider → API key → model, plus advanced settings.
export default function Command() {
  return <AISetupView />;
}
