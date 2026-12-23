import {
  Action,
  ActionPanel,
  AI,
  environment,
  Form,
  Icon,
  List,
  popToRoot,
  showToast,
  Toast,
  useNavigation,
} from "@raycast/api";
import { showFailureToast } from "@raycast/utils";
import { useEffect, useState } from "react";
import {
  activate,
  API_KEY_URLS,
  AdvancedSettings,
  DEFAULT_SETTINGS,
  getActiveProvider,
  getApiKey,
  getModel,
  getSettings,
  listModels,
  ModelOption,
  needsApiKey,
  Provider,
  PROVIDERS,
  providerLabel,
  saveApiKey,
  saveSettings,
} from "../providers";

type OnComplete = () => void;

// Step 1 of 3: choose a provider. Also the root of the Setup AI command.
export function AISetupView({ onComplete }: { onComplete?: OnComplete }) {
  const { push } = useNavigation();
  const [active, setActive] = useState<Provider>();
  const [activeModel, setActiveModel] = useState("");
  const [savedKeys, setSavedKeys] = useState<Partial<Record<Provider, boolean>>>({});
  const [isLoading, setIsLoading] = useState(true);

  const reload = async () => {
    const provider = await getActiveProvider();
    setActive(provider);
    setActiveModel(provider ? await getModel(provider) : "");
    const entries = await Promise.all(PROVIDERS.map(async (p) => [p, !!(await getApiKey(p))] as const));
    setSavedKeys(Object.fromEntries(entries));
    setIsLoading(false);
  };

  useEffect(() => {
    reload();
  }, []);

  // Refresh this screen and tell the caller (e.g. the main ClipyAI view) when setup changes.
  const done = () => {
    reload();
    onComplete?.();
  };

  const next = (provider: Provider) => {
    if (provider === "raycast") {
      if (!environment.canAccess(AI)) {
        showFailureToast("Raycast AI needs a Raycast Pro subscription", { title: "Raycast Pro Required" });
        return;
      }
      push(<ModelPickerView provider={provider} apiKey="" onComplete={done} />);
    } else {
      push(<ApiKeyForm provider={provider} onComplete={done} />);
    }
  };

  return (
    <List isLoading={isLoading} navigationTitle="Setup AI · Step 1 of 3: Provider">
      <List.Section title="Provider">
        {PROVIDERS.map((provider) => {
          const isActive = provider === active;
          const accessories: List.Item.Accessory[] = [];
          if (needsApiKey(provider) && savedKeys[provider])
            accessories.push({ icon: Icon.Key, tooltip: "API key saved" });
          if (isActive) accessories.push({ tag: "Current" });
          const subtitle = isActive
            ? activeModel || "Raycast default model"
            : provider === "raycast"
              ? "Uses your Raycast Pro plan · text only"
              : "Uses your API key";
          return (
            <List.Item
              key={provider}
              title={providerLabel(provider)}
              subtitle={subtitle}
              icon={isActive ? Icon.CheckCircle : Icon.Circle}
              accessories={accessories}
              actions={
                <ActionPanel>
                  <Action title="Continue" icon={Icon.ArrowRight} onAction={() => next(provider)} />
                </ActionPanel>
              }
            />
          );
        })}
      </List.Section>
      <List.Section title="More">
        <List.Item
          title="Advanced Settings"
          subtitle="Temperature, max tokens, history limit"
          icon={Icon.Gear}
          actions={
            <ActionPanel>
              <Action title="Open" icon={Icon.ArrowRight} onAction={() => push(<AdvancedSettingsForm />)} />
            </ActionPanel>
          }
        />
      </List.Section>
    </List>
  );
}

// Temperature, max tokens and history limit (previously extension preferences).
function AdvancedSettingsForm() {
  const { pop } = useNavigation();
  const [settings, setSettings] = useState<AdvancedSettings>();
  const [errors, setErrors] = useState<Partial<Record<keyof AdvancedSettings, string>>>({});

  useEffect(() => {
    getSettings().then(setSettings);
  }, []);

  const submit = async (values: Record<keyof AdvancedSettings, string>) => {
    const temperature = Number(values.temperature);
    const maxTokens = Number(values.maxTokens);
    const historyLimit = Number(values.historyLimit);
    const next: typeof errors = {};
    if (!values.temperature.trim() || Number.isNaN(temperature) || temperature < 0 || temperature > 2)
      next.temperature = "Enter a number from 0 to 2";
    if (!Number.isInteger(maxTokens) || maxTokens < 1) next.maxTokens = "Enter a whole number above 0";
    if (!Number.isInteger(historyLimit) || historyLimit < 1) next.historyLimit = "Enter a whole number above 0";
    setErrors(next);
    if (Object.keys(next).length) return;

    await saveSettings({ temperature, maxTokens, historyLimit });
    await showToast({ style: Toast.Style.Success, title: "Settings saved" });
    pop();
  };

  return (
    <Form
      navigationTitle="Setup AI · Advanced Settings"
      isLoading={!settings}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Save" icon={Icon.Checkmark} onSubmit={submit} />
        </ActionPanel>
      }
    >
      {settings && (
        <>
          <Form.TextField
            id="temperature"
            title="Temperature"
            info="Controls randomness, 0.0 to 2.0. Not sent to Claude models, which don't accept it."
            defaultValue={String(settings.temperature)}
            placeholder={String(DEFAULT_SETTINGS.temperature)}
            error={errors.temperature}
            onChange={() => errors.temperature && setErrors({ ...errors, temperature: undefined })}
          />
          <Form.TextField
            id="maxTokens"
            title="Max Tokens"
            info="Maximum response length"
            defaultValue={String(settings.maxTokens)}
            placeholder={String(DEFAULT_SETTINGS.maxTokens)}
            error={errors.maxTokens}
            onChange={() => errors.maxTokens && setErrors({ ...errors, maxTokens: undefined })}
          />
          <Form.TextField
            id="historyLimit"
            title="History Limit"
            info="Maximum number of actions to keep in history"
            defaultValue={String(settings.historyLimit)}
            placeholder={String(DEFAULT_SETTINGS.historyLimit)}
            error={errors.historyLimit}
            onChange={() => errors.historyLimit && setErrors({ ...errors, historyLimit: undefined })}
          />
        </>
      )}
    </Form>
  );
}

// Step 2 of 3: enter the API key. It is checked by loading the provider's model list.
function ApiKeyForm({ provider, onComplete }: { provider: Provider; onComplete?: OnComplete }) {
  const { push } = useNavigation();
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getApiKey(provider).then((saved) => {
      setApiKey(saved);
      setIsLoading(false);
    });
  }, [provider]);

  const submit = async () => {
    const key = apiKey.trim();
    if (!key) {
      setError("Enter an API key");
      return;
    }
    setIsLoading(true);
    const toast = await showToast({ style: Toast.Style.Animated, title: "Checking API key..." });
    try {
      const models = await listModels(provider, key);
      await saveApiKey(provider, key);
      toast.hide();
      push(<ModelPickerView provider={provider} apiKey={key} initialModels={models} onComplete={onComplete} />);
    } catch (e) {
      toast.hide();
      showFailureToast(e, { title: "API key didn't work" });
    } finally {
      setIsLoading(false);
    }
  };

  const keyUrl = API_KEY_URLS[provider];
  return (
    <Form
      navigationTitle={`Setup AI · Step 2 of 3: ${providerLabel(provider)} API Key`}
      isLoading={isLoading}
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Continue" icon={Icon.ArrowRight} onSubmit={submit} />
          {keyUrl && <Action.OpenInBrowser title="Create a New Key" url={keyUrl} />}
        </ActionPanel>
      }
    >
      <Form.Description
        title="Provider"
        text={`${providerLabel(provider)}${keyUrl ? `\nCreate a key at ${keyUrl}` : ""}`}
      />
      <Form.PasswordField
        id="apiKey"
        title="API Key"
        placeholder="Paste your API key"
        value={apiKey}
        error={error}
        onChange={(value) => {
          setApiKey(value);
          if (error) setError(undefined);
        }}
      />
    </Form>
  );
}

// Step 3 of 3: choose a model from the provider's current list.
function ModelPickerView({
  provider,
  apiKey,
  initialModels,
  onComplete,
}: {
  provider: Provider;
  apiKey: string;
  initialModels?: ModelOption[];
  onComplete?: OnComplete;
}) {
  const [models, setModels] = useState<ModelOption[]>(initialModels ?? []);
  const [current, setCurrent] = useState("");
  const [error, setError] = useState<string>();
  const [isLoading, setIsLoading] = useState(!initialModels);
  const [searchText, setSearchText] = useState("");

  useEffect(() => {
    getModel(provider).then(setCurrent);
    if (initialModels) return;
    listModels(provider, apiKey)
      .then(setModels)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load models"))
      .finally(() => setIsLoading(false));
  }, [provider, apiKey]);

  const choose = async (id: string) => {
    try {
      await activate(provider, id);
      await showToast({
        style: Toast.Style.Success,
        title: "AI set up",
        message: `${providerLabel(provider)} · ${id || "Raycast default"}`,
      });
      onComplete?.();
      await popToRoot();
    } catch (e) {
      showFailureToast(e, { title: "Could not save setup" });
    }
  };

  const typed = searchText.trim();
  const showCustom = typed && !models.some((m) => m.id === typed);

  return (
    <List
      isLoading={isLoading}
      navigationTitle={`Setup AI · Step 3 of 3: ${providerLabel(provider)} Model`}
      searchBarPlaceholder="Search models, or type any model ID"
      onSearchTextChange={setSearchText}
    >
      {error && !isLoading && !showCustom ? (
        <List.EmptyView
          icon={Icon.Warning}
          title="Couldn't load models"
          description={`${error}\n\nType a model ID in the search bar to use it anyway.`}
        />
      ) : null}
      {showCustom && (
        <List.Item
          title={`Use "${typed}"`}
          subtitle="Custom model ID"
          icon={Icon.Pencil}
          actions={
            <ActionPanel>
              <Action title="Use This Model" icon={Icon.Checkmark} onAction={() => choose(typed)} />
            </ActionPanel>
          }
        />
      )}
      {models.map((m) => (
        <List.Item
          key={m.id}
          title={m.name}
          subtitle={m.name !== m.id ? m.id : undefined}
          icon={m.id === current ? Icon.CheckCircle : Icon.Circle}
          accessories={m.id === current ? [{ tag: "Current" }] : []}
          actions={
            <ActionPanel>
              <Action title="Use This Model" icon={Icon.Checkmark} onAction={() => choose(m.id)} />
              <Action.CopyToClipboard title="Copy Model ID" content={m.id} />
            </ActionPanel>
          }
        />
      ))}
    </List>
  );
}
