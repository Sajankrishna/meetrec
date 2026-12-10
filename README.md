# My Meet Recorder

A small Chrome/Edge extension that records **your own** Google Meet calls (screen + everyone's
audio + your microphone) and saves a `.webm` file to a folder on your computer.

It shows a visible red **Recording** badge while it runs. Recording a call where you are a
participant is normal, but in many places you must tell the other people that you are recording —
please do.

## Install (load unpacked)

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick this folder: `F:\MLProjects\meet-recorder`.
4. Pin "My Meet Recorder" to the toolbar.

## Use

1. Join a Google Meet call.
2. Click the extension's toolbar icon → **Start recording** (or use the "● Record" button that
   appears at the bottom-right of the Meet page).
3. A red **REC** badge shows on the icon while it records.
4. Click **Stop** (or just leave the call) — the file is saved automatically.

## Where files go

Recordings save to your browser's **Downloads** folder, inside a subfolder (default
`MeetRecordings`). To change it:

- Set a different subfolder name in the extension popup, **or**
- Tick **Ask where to save each time** in the popup to choose a folder per recording, **or**
- Change the global download location in your browser settings.

Files are named `meet-YYYY-MM-DDTHH-MM-SS.webm`. Play them in Chrome, VLC, or most video players.

## Options (in the popup)

- **Record my microphone too** — on by default. Off = records only the call audio you hear.
- **Ask where to save each time** — shows a Save dialog for every recording.
- **Folder** — the subfolder under Downloads to save into.

## Notes & limits

- Chrome only lets an extension capture a tab after you click (the toolbar icon or the in-page
  button). A fully hands-off auto-start is intentionally not allowed, so you start each recording
  with one click.
- It records the **Meet browser tab**. Keep that tab open; you can switch to other tabs/apps while
  it records.
- Tab video quality follows what the tab shows (the Meet grid / whoever is pinned / a shared
  screen).
- `.webm` is the native format. If you need `.mp4`, convert afterwards (e.g. with ffmpeg:
  `ffmpeg -i meet-....webm meet.mp4`).

## Files

- `manifest.json` — extension manifest (MV3).
- `background.js` — starts/stops, owns the recorder document.
- `offscreen.html` / `offscreen.js` — captures the tab, mixes in your mic, saves the file.
- `popup.html` / `popup.js` — toolbar button and settings.
- `content.js` — the in-page Record button and the visible recording badge.
