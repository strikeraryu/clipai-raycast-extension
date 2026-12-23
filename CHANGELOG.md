# ClipyAI Changelog

## [Multiple AI Providers] - {PR_MERGE_DATE}

### Added

- Support for Anthropic (Claude), Google Gemini and Raycast AI (Raycast Pro, text only), alongside OpenAI
- New **Setup AI** command: pick a provider, enter its API key (checked right away), then pick a model
- Model list is loaded live from the provider, so new models show up without an update; any model ID can also be typed in
- Main screen shows the current provider and model, and opens Setup AI when nothing is set up
- Advanced Settings in Setup AI for temperature, max tokens and history limit

### Changed

- Quick actions now return only the finished text: one version, no options or preamble
- Rewrote the built-in quick action prompts
- Newer OpenAI (gpt-5, o-series) and Gemini 2.5+ models get enough token headroom to answer

### Removed

- All extension preferences. Provider, API key, model and advanced settings now live in **Setup AI**; existing users need to run it once

### Fixed

- Error toasts showed "[object Object]" instead of the actual error message

## [1.0.0] - Initial Release {PR_MERGE_DATE}

### Features

- AI-powered clipboard enhancement
- Support for text and image processing
- Quick actions with customizable hotkeys
- Interactive chat functionality
- Vision model support
- Customizable settings
- Real-time clipboard monitoring
- History feature for quick actions
  - View last 20 actions (configurable limit)
  - Reuse previous results
  - Clear history option
  - Timestamp and metadata for each action
- Configurable history limit in preferences

### Technical

- Integration with OpenAI Chat Completions API
- Vision model support (GPT-4 Vision)
- Clipboard monitoring for text and images
- TypeScript implementation with React
- Error handling and user feedback
- Modular component architecture
- State management for chat history
- File system integration for image processing
- Moved to Raycast's LocalStorage API for data persistence
- Improved component organization
- Enhanced error handling for invalid data
- Fixed circular dependencies in components
- Fixed history loading issues
- Improved error handling for invalid history items
- Fixed type issues with chat messages
