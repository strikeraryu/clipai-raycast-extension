import { AI, environment, LocalStorage } from "@raycast/api";
import Anthropic from "@anthropic-ai/sdk";
import { ChatMessage, ChatMessageContent } from "./types";
import { DEFAULT_CONFIG } from "./constants";

export type Provider = "openai" | "anthropic" | "gemini" | "raycast";

const PROVIDER_LABELS: Record<Provider, string> = {
  openai: "OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
  raycast: "Raycast AI",
};

// Used when no model has been saved for a provider yet.
const DEFAULT_MODELS: Record<Provider, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-opus-5-6",
  gemini: "gemini-2.5-flash",
  raycast: "", // empty = Raycast's default model
};

export const PROVIDERS: Provider[] = ["openai", "anthropic", "gemini", "raycast"];

export function providerLabel(provider: Provider): string {
  return PROVIDER_LABELS[provider];
}

// Where to create a key for each provider (Raycast AI uses the Raycast Pro subscription instead).
export const API_KEY_URLS: Partial<Record<Provider, string>> = {
  openai: "https://platform.openai.com/api-keys",
  anthropic: "https://platform.claude.com/settings/keys",
  gemini: "https://aistudio.google.com/apikey",
};

export function needsApiKey(provider: Provider): boolean {
  return provider !== "raycast";
}

// Setup is stored in Raycast's encrypted LocalStorage by the Setup AI command.
const PROVIDER_KEY = "clipyai_provider";
const apiKeyKey = (provider: Provider) => `clipyai_api_key_${provider}`;
const modelKey = (provider: Provider) => `clipyai_model_${provider}`;

export async function getActiveProvider(): Promise<Provider | undefined> {
  const saved = await LocalStorage.getItem<string>(PROVIDER_KEY);
  return PROVIDERS.includes(saved as Provider) ? (saved as Provider) : undefined;
}

export async function getApiKey(provider: Provider): Promise<string> {
  return ((await LocalStorage.getItem<string>(apiKeyKey(provider))) ?? "").trim();
}

export async function saveApiKey(provider: Provider, apiKey: string): Promise<void> {
  await LocalStorage.setItem(apiKeyKey(provider), apiKey.trim());
}

// The model saved for this provider, or the provider's default.
export async function getModel(provider: Provider): Promise<string> {
  const saved = await LocalStorage.getItem<string>(modelKey(provider));
  return saved?.trim() || DEFAULT_MODELS[provider];
}

// Last step of setup: the chosen model is saved and this provider becomes the active one.
export async function activate(provider: Provider, model: string): Promise<void> {
  await LocalStorage.setItem(modelKey(provider), model.trim());
  await LocalStorage.setItem(PROVIDER_KEY, provider);
}

export interface ActiveSetup {
  provider: Provider;
  model: string;
}

// The active provider and model, or undefined if setup hasn't been completed.
export async function getActiveSetup(): Promise<ActiveSetup | undefined> {
  const provider = await getActiveProvider();
  if (!provider) return undefined;
  if (provider === "raycast" && !environment.canAccess(AI)) return undefined;
  if (needsApiKey(provider) && !(await getApiKey(provider))) return undefined;
  return { provider, model: await getModel(provider) };
}

// Advanced settings, edited in Setup AI → Advanced Settings.
export interface AdvancedSettings {
  temperature: number; // 0–2
  maxTokens: number;
  historyLimit: number;
}

const SETTINGS_KEY = "clipyai_settings";

export const DEFAULT_SETTINGS: AdvancedSettings = {
  temperature: DEFAULT_CONFIG.temperature,
  maxTokens: DEFAULT_CONFIG.maxTokens,
  historyLimit: 20,
};

export async function getSettings(): Promise<AdvancedSettings> {
  try {
    const saved = await LocalStorage.getItem<string>(SETTINGS_KEY);
    return { ...DEFAULT_SETTINGS, ...(saved ? (JSON.parse(saved) as Partial<AdvancedSettings>) : {}) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: AdvancedSettings): Promise<void> {
  await LocalStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export interface ModelOption {
  id: string;
  name: string;
}

// Fetch the models the provider currently offers to this API key. Also serves as the key check.
export async function listModels(provider: Provider, apiKey: string): Promise<ModelOption[]> {
  if (provider === "raycast") {
    return Object.entries(AI.Model).map(([name, id]) => ({ id, name: name.replace(/_/g, " ") }));
  }

  if (provider === "anthropic") {
    const client = new Anthropic({ apiKey });
    const models: ModelOption[] = [];
    for await (const m of client.models.list()) models.push({ id: m.id, name: m.display_name });
    return models;
  }

  if (provider === "gemini") {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", {
      headers: { "x-goog-api-key": apiKey },
    });
    if (!response.ok) throw new Error(await readErrorMessage(response));
    const data = (await response.json()) as {
      models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[];
    };
    return (data.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => {
        const id = m.name.replace(/^models\//, "");
        return { id, name: m.displayName || id };
      });
  }

  const response = await fetch("https://api.openai.com/v1/models", {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));
  const data = (await response.json()) as { data?: { id: string; created?: number }[] };
  // Keep chat models only; the endpoint also returns embedding, audio, image and similar models.
  return (data.data ?? [])
    .filter((m) => /^(gpt-|o\d|chatgpt-)/.test(m.id))
    .filter((m) => !/(audio|realtime|tts|transcribe|image|embedding|search|instruct)/.test(m.id))
    .sort((x, y) => (y.created ?? 0) - (x.created ?? 0))
    .map((m) => ({ id: m.id, name: m.id }));
}

function hasImages(messages: ChatMessage[]): boolean {
  return messages.some((m) => Array.isArray(m.content) && m.content.some((c) => c.type === "image_url"));
}

function partsOf(content: ChatMessage["content"]): ChatMessageContent[] {
  return typeof content === "string" ? [{ type: "text", text: content }] : content;
}

function textOf(content: ChatMessage["content"]): string {
  return partsOf(content)
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("\n");
}

// Images are stored as data URLs ("data:image/png;base64,....")
function parseDataUrl(url: string): { mimeType: string; data: string } {
  const match = url.match(/^data:([^;]+);base64,(.*)$/);
  if (!match) throw new Error("Only inline (base64) images are supported");
  return { mimeType: match[1], data: match[2] };
}

interface CallOptions {
  model: string;
  apiKey: string;
  temperature: number;
  maxTokens: number;
}

async function readErrorMessage(response: Response): Promise<string> {
  let message = `HTTP ${response.status}: ${response.statusText}`;
  try {
    const data = (await response.json()) as { error?: { message?: string } };
    if (data?.error?.message) message = data.error.message;
  } catch {
    /* ignore */
  }
  return message;
}

async function callOpenAI(messages: ChatMessage[], opts: CallOptions): Promise<string> {
  let model = opts.model;
  const withImages = hasImages(messages);
  // gpt-3.5 models can't read images; use gpt-4o for those requests
  if (withImages && model.toLowerCase().startsWith("gpt-3.5")) model = "gpt-4o";

  // Reasoning models (gpt-5*, o1/o3/o4*) only accept the default temperature, and their hidden
  // reasoning counts toward the token limit, so they get extra headroom.
  const isReasoningModel = /^(o\d|gpt-5)/i.test(model);

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${opts.apiKey}` },
    body: JSON.stringify({
      model,
      messages,
      // max_completion_tokens replaces max_tokens, which newer models reject
      max_completion_tokens: isReasoningModel ? Math.max(opts.maxTokens, 16000) : opts.maxTokens,
      ...(isReasoningModel ? {} : { temperature: opts.temperature }),
    }),
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));

  const data = (await response.json()) as {
    choices?: { message?: { content?: unknown; refusal?: string }; finish_reason?: string }[];
  };
  const choice = data.choices?.[0];
  const content = choice?.message?.content;
  if (choice?.message?.refusal) throw new Error(choice.message.refusal);
  if (typeof content !== "string" || !content) {
    throw new Error(
      choice?.finish_reason === "length"
        ? "OpenAI ran out of tokens before answering. Raise Max Tokens in Setup AI → Advanced Settings."
        : "Empty response from OpenAI API",
    );
  }
  return content;
}

async function callAnthropic(messages: ChatMessage[], opts: CallOptions): Promise<string> {
  const client = new Anthropic({ apiKey: opts.apiKey });

  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => textOf(m.content))
    .join("\n\n");

  const converted: Anthropic.MessageParam[] = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role as "user" | "assistant",
      content: partsOf(m.content).map((c): Anthropic.ContentBlockParam => {
        if (c.type === "image_url" && c.image_url) {
          const { mimeType, data } = parseDataUrl(c.image_url.url);
          return {
            type: "image",
            source: { type: "base64", media_type: mimeType as Anthropic.Base64ImageSource["media_type"], data },
          };
        }
        return { type: "text", text: c.text ?? "" };
      }),
    }));

  // Temperature is not sent: current Claude models reject it. Thinking tokens count
  // toward max_tokens, so keep enough headroom that answers aren't cut off.
  const response = await client.messages.create({
    model: opts.model,
    max_tokens: Math.max(opts.maxTokens, 16000),
    ...(system ? { system } : {}),
    messages: converted,
  });

  if (response.stop_reason === "refusal") throw new Error("Claude declined this request");
  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  if (!text) throw new Error("Empty response from Anthropic API");
  return text;
}

async function callGemini(messages: ChatMessage[], opts: CallOptions): Promise<string> {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => textOf(m.content))
    .join("\n\n");

  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: partsOf(m.content).map((c) => {
        if (c.type === "image_url" && c.image_url) {
          const { mimeType, data } = parseDataUrl(c.image_url.url);
          return { inline_data: { mime_type: mimeType, data } };
        }
        return { text: c.text ?? "" };
      }),
    }));

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(opts.model)}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": opts.apiKey },
    body: JSON.stringify({
      contents,
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      // Gemini 2.5+ models think before answering and that counts toward maxOutputTokens,
      // so keep enough headroom that answers aren't empty or cut off.
      generationConfig: { temperature: opts.temperature, maxOutputTokens: Math.max(opts.maxTokens, 16000) },
    }),
  });
  if (!response.ok) throw new Error(await readErrorMessage(response));

  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  };
  const candidate = data.candidates?.[0];
  const text = candidate?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) {
    const reason = candidate?.finishReason;
    throw new Error(
      reason === "MAX_TOKENS"
        ? "Gemini ran out of tokens before answering. Raise Max Tokens in Setup AI → Advanced Settings."
        : `Empty response from Gemini API${reason ? ` (${reason})` : ""}`,
    );
  }
  return text;
}

async function callRaycastAI(messages: ChatMessage[], model: string, temperature: number): Promise<string> {
  if (hasImages(messages)) {
    throw new Error("Raycast AI can't read images here. Use an OpenAI, Claude or Gemini model for images.");
  }
  // AI.ask takes one prompt, so flatten the conversation into a transcript.
  const prompt =
    messages.length === 1
      ? textOf(messages[0].content)
      : messages.map((m) => `${m.role.toUpperCase()}: ${textOf(m.content)}`).join("\n\n") + "\n\nASSISTANT:";

  return AI.ask(prompt, {
    creativity: Math.min(Math.max(temperature / 2, 0), 1), // map 0–2 temperature onto 0–1 creativity
    ...(model ? { model: model as AI.Model } : {}),
  });
}

// Send the conversation to the provider and model chosen in Setup AI.
export async function callAI(messages: ChatMessage[]): Promise<string> {
  const setup = await getActiveSetup();
  if (!setup) throw new Error("Set up an AI provider first (Setup AI)");
  const { provider, model } = setup;
  const settings = await getSettings();
  const opts: CallOptions = {
    model,
    apiKey: await getApiKey(provider),
    temperature: settings.temperature,
    maxTokens: settings.maxTokens,
  };

  switch (provider) {
    case "anthropic":
      return callAnthropic(messages, opts);
    case "gemini":
      return callGemini(messages, opts);
    case "raycast":
      return callRaycastAI(messages, model, opts.temperature);
    default:
      return callOpenAI(messages, opts);
  }
}
