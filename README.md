# Loop Rewind

A SillyTavern extension for "return by death" time-loop roleplay.

1. The narrator writes `<!--checkpoint-->` at the end of a message to set a save point.
2. The narrator writes `<!--death-->` when the player's character dies.
3. The extension asks the model for a short summary of the loop, creates a branch from the last save point, and puts all loop summaries into the prompt. Only the player's character remembers them.

HTML comments are invisible in the chat, but the model still reads them.

**Turn off "Trim Incomplete Sentences"** (Advanced Formatting). It cuts a reply at the last `!`, which is the `<!` of the marks, so the marks get lost. The extension shows a warning when it is on.

## Install

Extensions → Install extension → paste this repository URL. Or copy the folder to `public/scripts/extensions/third-party/`.

## Settings (Extensions → Loop Rewind)

- **Ask before rewind**: a confirm popup before each rewind.
- **Summary prompt**: what the model is asked when a loop ends.
- **Loop memory**: the summaries for the current chat. You can edit them.
- **Rewind now**: rewind by hand, if the narrator forgot the death mark.
- **Reset loops**: clear the loop memory of the current chat.

Tell your narrator to use the marks, for example in the system prompt:

```
Set a save point at the start of each new problem, never mid-fight: end the message with <!--checkpoint-->.
When {{user}} dies, describe it briefly, end the message with <!--death--> and stop.
```

Needs SillyTavern 1.19 or newer. Single-character chats only.
