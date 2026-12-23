![ClipyAi](./media//ClipyAi.png)

# ClipyAI

A powerful Raycast extension that brings AI-powered clipboard enhancement to your workflow. ClipyAI works with OpenAI, Anthropic (Claude), Google Gemini or Raycast AI to help you process both text and images directly from your clipboard.

## Features

- 🤖 **AI-Powered Processing**: Use OpenAI, Claude, Gemini or Raycast AI models for text and image processing
- 🖼️ **Image Support**: Works with images on OpenAI, Claude and Gemini models
- ⚡ **Quick Actions**: Customizable hotkeys for common tasks
- 📝 **Action History**: Keep track of your last 20 actions (configurable)
- 💬 **Interactive Chat**: Start conversations with your clipboard content
- 🎨 **Beautiful UI**: Clean and intuitive Raycast interface
- 🔄 **Real-time Processing**: Instant clipboard content analysis

## Requirements

- Raycast
- An API key for OpenAI, Anthropic (Claude) or Google Gemini, or a Raycast Pro subscription for Raycast AI
- macOS

## Setup

1. Install the extension through Raycast
2. Run the **Setup AI** command: pick a provider, paste its API key (checked right away), then pick a model from the provider's live list
3. Run **Setup AI** again any time to switch provider, key or model, or to change Advanced Settings
4. (Optional) Customize your hotkeys and quick actions
5. (Optional) Adjust temperature, max tokens and history limit in **Setup AI → Advanced Settings**

## Configuration

### API Settings

- **Provider, API key and model**: Set with the **Setup AI** command (OpenAI, Anthropic (Claude), Google Gemini, or Raycast AI with Raycast Pro, text only). Keys are kept in Raycast's encrypted local storage, one per provider. The model list is fetched from the provider each time, so new models show up without an extension update; you can also type any model ID.
- **Advanced Settings** (in **Setup AI**):
  - **Temperature**: Response creativity (0.0 - 2.0)
  - **Max Tokens**: Maximum response length
  - **History Limit**: Number of actions to keep in history (default: 20)

All settings live in the **Setup AI** command; the extension has no Raycast preferences.

### Hotkeys

Customize quick actions with your own:

- Title
- Prompt
- Icon
- Description

## Usage

1. **Quick Actions**:

   - Copy any text or image to clipboard
   - Launch ClipyAI through Raycast
   - Select a quick action
   - Get instant AI-powered results

2. **Chat Mode**:

   - Start a conversation with your clipboard content
   - Maintain context through multiple messages
   - Copy responses or entire conversations

3. **Image Processing**:

   - Copy images to clipboard
   - ClipyAI automatically switches to vision-enabled models
   - Process images with text context

4. **History**:
   - View your last actions
   - Reuse previous results
   - Clear history when needed
   - Track action timestamps

## Tips

- Use specific prompts for better results
- Combine text and images for richer context
- Save frequently used prompts as quick actions
- Use history to track and reuse successful prompts

## Screenshots

### Quick Actions Menu
![Quick Action](./media/Quick%20Actions%20Menu.png)
Shows all the quick actions and provide easy access to them.

### Quick Action
![Quick Actions](./media/Quick%20Action.png)
Displays action details, character count, word count, and available operations for the current clipboard content.

### Chat Interface
![Chat Interface](./media/Chat.png)
Shows the chat interface with message count, character count, and real-time status indicators. 

### History View
![History](./media/History.png)
View and manage your action history with detailed timestamps and results.

### Settings and Configuration
![Settings](./media/Quick%20Actions%20Settings.png)
Customize your quick actions with titles, prompts, and icons.

## Shortcuts

### Global Shortcuts
- `⌘ + Space` - Open Raycast (default Raycast shortcut)
- Type `clipyai` to access the extension

### In Hotkeys/Quick Actions Settings (Manage Hotkeys)
- Access from: Main Menu `⌘ + K` > Manage Hotkeys
- `⌘ + R` - Reset hotkeys to defaults
- `⌘ + Enter` - Delete a hotkey
- `Enter` - Edit a hotkey
- `⌘ + K` > `Add Hotkey` - to add a new hotkey

### In Chat View
- `Enter` - To type the message
- `⌘ + Enter` - Send message in Message Menu
- `⌘ + Enter` - Copy Last Response in Chat Menu
- Access from: Main Menu > Start Chat

### In Quick Actions
- `Enter` - Copy The Response
- `⌘ + Enter` - Expand To Chat
- Access from: Main Menu > Select the quick action
