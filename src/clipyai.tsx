import {
  ActionPanel,
  Action,
  List,
  showToast,
  Toast,
  Clipboard,
  Detail,
  useNavigation,
  Form,
  Icon,
  Color,
  LocalStorage,
} from "@raycast/api";
import { useState, useEffect, useCallback } from "react";
import { ChatMessage, HotKey, EnhancedClipboardData, HistoryItem } from "./types";
import { HotkeysSettingsView } from "./components/settings";
import { HistoryView } from "./components/history";
import { AISetupView } from "./components/ai-setup";
import { ResultView } from "./components/ResultView";
import { ActiveSetup, callAI, getActiveSetup, getSettings, providerLabel } from "./providers";
import { DEFAULT_HOTKEYS } from "./hotkeys";
import { QUICK_ACTION_SYSTEM_PROMPT } from "./constants";
import fs from "fs";
import { showFailureToast } from "@raycast/utils";

// Enhanced clipboard loading with image support
async function loadClipboardData(): Promise<EnhancedClipboardData> {
  try {
    // Try to read clipboard content
    const clipboardContent = await Clipboard.read();
    const text = clipboardContent.text?.trim();
    const images: ImageData[] = [];

    // Process images if present
    if (clipboardContent.file) {
      try {
        let filePath = clipboardContent.file;
        if (filePath.startsWith("file://")) {
          filePath = new URL(filePath).pathname;
          filePath = decodeURIComponent(filePath);
        }
        const fileBuffer = fs.readFileSync(filePath);
        const base64 = fileBuffer.toString("base64");
        const mimeType = "image/png";
        images.push({
          base64,
          mimeType,
        });
      } catch (error) {
        console.error("Error processing clipboard image:", error);
      }
    }

    // Determine clipboard type
    if (images.length > 0 && text) {
      return { type: "mixed", text, images };
    } else if (images.length > 0) {
      return { type: "image", images };
    } else if (text) {
      return { type: "text", text };
    } else {
      return { type: "empty" };
    }
  } catch (error) {
    console.error("Error reading clipboard:", error);
    return { type: "empty" };
  }
}

// Create chat message content from clipboard data
export function createMessageContent(prompt: string, clipboardData: EnhancedClipboardData): ChatMessage["content"] {
  type ContentItem =
    | { type: "text"; text: string }
    | { type: "image_url"; image_url: { url: string; detail: "high" | "low" } };

  const content: ContentItem[] = [];

  // Add the prompt text
  if (prompt.trim()) {
    content.push({
      type: "text",
      text: prompt,
    });
  }

  // Add clipboard text if present
  if (clipboardData.text) {
    // With an instruction, fence the clipboard text so the model can tell the two apart
    const textToAdd = prompt.trim() ? `\n\n<clipboard>\n${clipboardData.text}\n</clipboard>` : clipboardData.text;
    if (content.length > 0 && content[0].type === "text") {
      content[0].text += textToAdd;
    } else {
      content.push({
        type: "text",
        text: textToAdd,
      });
    }
  }

  // Add images if present
  if (clipboardData.images && clipboardData.images.length > 0) {
    clipboardData.images.forEach((image) => {
      content.push({
        type: "image_url",
        image_url: {
          url: `data:${image.mimeType};base64,${image.base64}`,
          detail: "high",
        },
      });
    });
  }

  // Return appropriate format
  if (content.length === 1 && content[0].type === "text") {
    return content[0].text;
  }
  return content;
}

function ChatInputForm({ onSubmit }: { onSubmit: (input: string) => Promise<void> }) {
  const [isLoading, setIsLoading] = useState(false);
  const { pop } = useNavigation();

  const handleSubmit = async (values: { message: string }) => {
    if (!values.message.trim()) {
      showFailureToast("Please enter a message", { title: "Empty Message" });
      return;
    }

    setIsLoading(true);
    try {
      await onSubmit(values.message);
      pop();
    } catch (error) {
      console.error(error);
      showFailureToast(error, { title: "Error" });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Form
      isLoading={isLoading}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Send Message" icon={Icon.ArrowRight} onSubmit={handleSubmit} />
          <Action title="Cancel" icon={Icon.XMarkCircle} onAction={pop} />
        </ActionPanel>
      }
    >
      <Form.TextArea
        id="message"
        title="Your Message"
        placeholder="Type your message here..."
        enableMarkdown
        autoFocus
      />
    </Form>
  );
}

// Add ImageData type definition
interface ImageData {
  base64: string;
  mimeType: string;
}

export function ChatView({ initialMessages }: { initialMessages: ChatMessage[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [isLoading, setIsLoading] = useState(false);
  const { pop, push } = useNavigation();

  // Format messages for display
  const displayMessages = [...messages].reverse();

  const conversationMarkdown = displayMessages
    .map((msg) => {
      const role = msg.role === "user" ? "🧑‍💻 You" : "🤖 Assistant";
      let content = "";

      if (typeof msg.content === "string") {
        content = msg.content;
      } else if (Array.isArray(msg.content)) {
        const textParts = msg.content
          .filter((c) => c.type === "text")
          .map((c) => c.text)
          .join(" ");
        const imageCount = msg.content.filter((c) => c.type === "image_url").length;
        content = imageCount > 0 ? `[${imageCount} Image${imageCount > 1 ? "s" : ""}] ${textParts}` : textParts;
      }

      return `## ${role}\n\n${content}`;
    })
    .join("\n\n---\n\n");

  const lastAssistantMessage = messages
    .slice()
    .reverse()
    .find((msg) => msg.role === "assistant")?.content;

  const lastAssistantText =
    typeof lastAssistantMessage === "string"
      ? lastAssistantMessage
      : Array.isArray(lastAssistantMessage)
        ? lastAssistantMessage.find((c) => c.type === "text")?.text || ""
        : "";

  const sendNewMessage = useCallback(() => {
    const handleSubmit = async (input: string) => {
      // Create the new user message
      const userMessage: ChatMessage = { role: "user", content: input };

      // Update messages with the new user message
      const newMessages = [...messages, userMessage];
      setMessages(newMessages);
      setIsLoading(true);

      try {
        // Send the full conversation history to the configured model
        const response = await callAI(newMessages);
        const assistantMessage: ChatMessage = { role: "assistant", content: response };
        setMessages([...newMessages, assistantMessage]);

        showToast({
          style: Toast.Style.Success,
          title: "Response received",
        });
      } catch (error) {
        console.error(error);
        showFailureToast(error, { title: "Error" });
      } finally {
        setIsLoading(false);
      }
    };

    push(<ChatInputForm onSubmit={handleSubmit} />);
  }, [messages, push]);

  return (
    <Detail
      markdown={conversationMarkdown}
      isLoading={isLoading}
      navigationTitle="Chat"
      actions={
        <ActionPanel>
          <ActionPanel.Section title="Chat Actions">
            <Action title="Send Message" icon={Icon.ArrowRight} onAction={sendNewMessage} />
            {lastAssistantText && <Action.CopyToClipboard title="Copy Last Response" content={lastAssistantText} />}
            <Action.CopyToClipboard
              title="Copy Full Conversation"
              content={displayMessages
                .map((msg) => {
                  if (typeof msg.content === "string") {
                    return `${msg.role}: ${msg.content}`;
                  } else if (Array.isArray(msg.content)) {
                    const textParts = msg.content
                      .filter((c) => c.type === "text")
                      .map((c) => c.text)
                      .join(" ");
                    const imageCount = msg.content.filter((c) => c.type === "image_url").length;
                    return `${msg.role}: ${imageCount > 0 ? `[${imageCount} Image${imageCount > 1 ? "s" : ""}] ` : ""}${textParts}`;
                  }
                  return `${msg.role}: [Unknown content]`;
                })
                .join("\n\n")}
            />
          </ActionPanel.Section>
          <ActionPanel.Section title="Navigation">
            <Action title="Back to Menu" icon={Icon.ArrowLeft} onAction={pop} />
          </ActionPanel.Section>
        </ActionPanel>
      }
      metadata={
        <Detail.Metadata>
          <Detail.Metadata.Label title="Messages" text={messages.length.toString()} />
          <Detail.Metadata.Label title="Characters" text={conversationMarkdown.length.toString()} />
          <Detail.Metadata.Separator />
          <Detail.Metadata.TagList title="Status">
            <Detail.Metadata.TagList.Item
              text={isLoading ? "Thinking..." : "Ready"}
              color={isLoading ? Color.Orange : Color.Green}
            />
          </Detail.Metadata.TagList>
        </Detail.Metadata>
      }
    />
  );
}

// Function to load hotkeys from storage
async function loadSavedHotkeys(): Promise<HotKey[]> {
  try {
    // Try loading from LocalStorage
    const savedHotkeys = await LocalStorage.getItem("clipyai_hotkeys");
    if (savedHotkeys && typeof savedHotkeys === "string") {
      return JSON.parse(savedHotkeys);
    }

    return DEFAULT_HOTKEYS;
  } catch (error) {
    console.error("Error loading hotkeys:", error);
    return DEFAULT_HOTKEYS;
  }
}

// Function to add item to history
async function addToHistory(item: HistoryItem) {
  try {
    const history = await LocalStorage.getItem("clipyai_history");
    let historyItems: HistoryItem[] = [];

    if (history && typeof history === "string") {
      historyItems = JSON.parse(history);
    }

    // Add new item at the beginning
    historyItems.unshift(item);

    // Limit history size
    const limit = (await getSettings()).historyLimit;
    if (historyItems.length > limit) {
      historyItems = historyItems.slice(0, limit);
    }

    await LocalStorage.setItem("clipyai_history", JSON.stringify(historyItems));
  } catch (error) {
    console.error("Error saving to history:", error);
  }
}

function MainMenu() {
  const [clipboardData, setClipboardData] = useState<EnhancedClipboardData>({ type: "empty" });
  const [hotkeys, setHotkeys] = useState<HotKey[]>(DEFAULT_HOTKEYS);
  const [isLoading, setIsLoading] = useState(false);
  const { push, pop } = useNavigation();

  const loadClipboard = useCallback(async () => {
    const data = await loadClipboardData();
    setClipboardData(data);
  }, []);

  const loadHotkeys = useCallback(async () => {
    const savedHotkeys = await loadSavedHotkeys();
    setHotkeys(savedHotkeys);
  }, []);

  const [aiSetup, setAISetup] = useState<ActiveSetup>();
  const loadAISetup = useCallback(async () => {
    setAISetup(await getActiveSetup());
  }, []);

  const openAISetup = useCallback(() => {
    push(<AISetupView onComplete={loadAISetup} />);
  }, [push, loadAISetup]);

  // Load initial data
  useEffect(() => {
    loadClipboard();
    loadHotkeys();
    loadAISetup();
  }, [loadClipboard, loadHotkeys, loadAISetup]);

  // Watch for changes in LocalStorage
  useEffect(() => {
    const checkHotkeys = async () => {
      const savedHotkeys = await loadSavedHotkeys();
      const savedHotkeysStr = JSON.stringify(savedHotkeys);
      const currentHotkeysStr = JSON.stringify(hotkeys);

      if (savedHotkeysStr !== currentHotkeysStr) {
        setHotkeys(savedHotkeys);
      }
    };

    const interval = setInterval(checkHotkeys, 1000);
    return () => clearInterval(interval);
  }, [hotkeys]);

  const openHotkeySettings = useCallback(() => {
    const handleSettingsChange = async () => {
      await loadHotkeys();
    };

    const handleClose = () => {
      loadHotkeys();
      pop();
    };

    push(<HotkeysSettingsView onSettingsChange={handleSettingsChange} onClose={handleClose} />);
  }, [push, pop, loadHotkeys]);

  const executeHotkey = useCallback(
    async (hotkey: HotKey) => {
      if (!(await getActiveSetup())) {
        showToast({
          style: Toast.Style.Failure,
          title: "Set up AI first",
          message: "Choose a provider, API key and model",
        });
        openAISetup();
        return;
      }

      if (clipboardData.type === "empty") {
        showFailureToast("No text or image found in clipboard", { title: "No Content" });
        return;
      }

      setIsLoading(true);
      showToast({
        style: Toast.Style.Animated,
        title: `Executing ${hotkey.title}...`,
      });

      try {
        const userContent = createMessageContent(hotkey.prompt, clipboardData);
        const messages: ChatMessage[] = [
          { role: "system", content: QUICK_ACTION_SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ];

        const result = await callAI(messages);

        // Add to history
        const historyItem: HistoryItem = {
          id: `history-${Date.now()}`,
          timestamp: Date.now(),
          hotkey,
          clipboardData,
          result,
        };
        await addToHistory(historyItem);

        push(<ResultView result={result} clipboardData={clipboardData} hotkey={hotkey} />);

        showToast({
          style: Toast.Style.Success,
          title: "Response generated",
        });
      } catch (error) {
        console.error(error);
        showFailureToast(error, { title: "Error" });
      } finally {
        setIsLoading(false);
      }
    },
    [clipboardData, push, openAISetup],
  );

  const startChat = useCallback(async () => {
    if (!(await getActiveSetup())) {
      showToast({
        style: Toast.Style.Failure,
        title: "Set up AI first",
        message: "Choose a provider, API key and model",
      });
      openAISetup();
      return;
    }

    if (clipboardData.type === "empty") {
      showFailureToast("No text or image found in clipboard", { title: "No Content" });
      return;
    }

    setIsLoading(true);
    showToast({
      style: Toast.Style.Animated,
      title: "Starting chat...",
    });

    try {
      // Create initial message with clipboard content
      const userContent = createMessageContent("", clipboardData);
      const initialMessages: ChatMessage[] = [{ role: "user", content: userContent }];

      // Start chat with system message and clipboard content
      push(<ChatView initialMessages={initialMessages} />);

      showToast({
        style: Toast.Style.Success,
        title: "Chat started",
      });
    } catch (error) {
      console.error(error);
      showFailureToast(error, { title: "Error" });
    } finally {
      setIsLoading(false);
    }
  }, [clipboardData, push, openAISetup]);

  const hasValidClipboard = clipboardData.type !== "empty";

  const getClipboardPreview = () => {
    const parts: string[] = [];

    if (clipboardData.text) {
      const textPreview =
        clipboardData.text.length > 100 ? `${clipboardData.text.substring(0, 100)}...` : clipboardData.text;
      parts.push(textPreview);
    }

    if (clipboardData.images && clipboardData.images.length > 0) {
      parts.push(`[${clipboardData.images.length} image${clipboardData.images.length > 1 ? "s" : ""}]`);
    }

    return parts.length > 0 ? parts.join(" ") : "No content in clipboard";
  };

  const getClipboardCharCount = () => {
    let count = clipboardData.text?.length || 0;
    if (clipboardData.images && clipboardData.images.length > 0) {
      count += clipboardData.images.length * 1000; // Rough estimate for image "size"
    }
    return count;
  };

  const getClipboardIcon = () => {
    switch (clipboardData.type) {
      case "text":
        return Icon.Text;
      case "image":
        return Icon.Image;
      case "mixed":
        return Icon.Document;
      default:
        return Icon.ExclamationMark;
    }
  };

  const settingActionPanel = (
    <ActionPanel.Section title="Settings">
      <Action title="View History" icon={Icon.Clock} onAction={() => push(<HistoryView />)} />
      <Action title="Set up AI" icon={Icon.Stars} onAction={openAISetup} />
      <Action title="Manage Hotkeys" icon={Icon.Gear} onAction={openHotkeySettings} />
      <Action title="Refresh Clipboard" icon={Icon.ArrowClockwise} onAction={loadClipboard} />
    </ActionPanel.Section>
  );

  return (
    <List
      isLoading={isLoading}
      searchBarPlaceholder="Search hotkeys..."
      actions={<ActionPanel>{settingActionPanel}</ActionPanel>}
    >
      <List.Section title="AI">
        <List.Item
          title={aiSetup ? providerLabel(aiSetup.provider) : "Setup AI"}
          subtitle={aiSetup ? aiSetup.model || "Raycast default model" : "Choose a provider, API key and model"}
          icon={Icon.Stars}
          accessories={[
            aiSetup
              ? { tag: { value: "Ready", color: Color.Green } }
              : { tag: { value: "Not set up", color: Color.Orange } },
          ]}
          actions={
            <ActionPanel>
              <Action title={aiSetup ? "Change AI Setup" : "Set up AI"} icon={Icon.Stars} onAction={openAISetup} />
              {settingActionPanel}
            </ActionPanel>
          }
        />
      </List.Section>
      <List.Section title="Chat">
        <List.Item
          title="Start Chat"
          subtitle={`Begin conversation with clipboard ${clipboardData.type}`}
          icon={Icon.Message}
          accessories={[
            {
              tag: hasValidClipboard ? "Ready" : "No content",
              icon: getClipboardIcon(),
            },
          ]}
          actions={
            <ActionPanel>
              <Action title="Start Chat" icon={Icon.Message} onAction={startChat} />
              {settingActionPanel}
            </ActionPanel>
          }
        />
      </List.Section>

      <List.Section title="Quick Actions">
        {hotkeys.map((hotkey) => (
          <List.Item
            key={hotkey.id}
            title={hotkey.title}
            subtitle={hotkey.subtitle}
            icon={hotkey.icon}
            accessories={[
              {
                tag: clipboardData.type !== "empty" ? "Ready" : "No content",
                icon: getClipboardIcon(),
              },
            ]}
            actions={
              <ActionPanel>
                <Action title={hotkey.title} icon={hotkey.icon} onAction={() => executeHotkey(hotkey)} />
                {settingActionPanel}
              </ActionPanel>
            }
          />
        ))}
      </List.Section>

      <List.Section title="Clipboard Preview">
        <List.Item
          title={`Current Clipboard (${clipboardData.type})`}
          subtitle={getClipboardPreview()}
          icon={getClipboardIcon()}
          accessories={[
            {
              text: hasValidClipboard ? `~${getClipboardCharCount()} chars` : undefined,
              tag: hasValidClipboard ? "Ready" : "Empty",
              icon: getClipboardIcon(),
            },
          ]}
          actions={
            <ActionPanel>
              <Action title="Refresh Clipboard" icon={Icon.ArrowClockwise} onAction={loadClipboard} />
              {clipboardData.text && (
                <Action.CopyToClipboard title="Copy Clipboard Text" content={clipboardData.text} />
              )}
              {settingActionPanel}
            </ActionPanel>
          }
        />
      </List.Section>
    </List>
  );
}

export default function Command() {
  return <MainMenu />;
}
