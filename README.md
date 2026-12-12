# YouTube Focus Mode

A lightweight Chrome & Edge (Manifest V3) browser extension built for students who want to study on YouTube without getting pulled into Shorts, home feed rabbit holes, or suggested video loops.

## Features

- **Toolbar Study Mode Switch**: Toggle Study Mode **ON** when it is time to study and **OFF** whenever you want normal YouTube back.
- **Hides Distractions**:
  - **YouTube Shorts**: Hides Shorts shelves, Shorts search cards, the sidebar Shorts link, channel Shorts tabs, and blocks `/shorts/` pages (pausing playback automatically).
  - **Home Feed**: Replaces the algorithmic Home feed with a calm Focus card while keeping the search bar usable for lectures.
  - **Suggested Videos**: Hides the "Up Next" / related videos sidebar and end-screen recommendation cards on watch pages, while keeping lecture playlists and chapters intact.
- **Persistent Session Goal & Timer**:
  - Set a goal for your study session and track minutes spent in both the toolbar popup and a small collapsible panel on YouTube.
  - Uses wall-clock timestamps stored in `chrome.storage.local`, so the timer stays accurate even if you close the tab, let the background service worker sleep, or close and reopen the browser.
- **Settings Page**: Customize what gets hidden (Shorts, Home Feed, Suggested Videos, End-Screen Cards, Comments, Floating Study Panel) with instant updates across open YouTube tabs.

## Install in Under 5 Minutes (Chrome or Edge)

1. Download or clone this repository to a folder on your computer.
2. Open your browser extensions page:
   - **Google Chrome**: `chrome://extensions`
   - **Microsoft Edge**: `edge://extensions`
3. Turn on **Developer mode** (toggle in the top-right in Chrome, or left sidebar in Edge).
4. Click **Load unpacked** and select this project folder (the folder containing `manifest.json`).
5. Click the puzzle-piece Extensions icon in your toolbar and **Pin** **YouTube Focus Mode** for quick access.

## How to Use

1. Click the **YouTube Focus Mode** icon in your toolbar.
2. Enter your **Session Goal** (e.g., `Finish Physics Lecture 4`).
3. Flip **Study Mode** **ON**.
4. Open [youtube.com](https://www.youtube.com) and search for your study topic—Shorts, the Home feed, and Suggested videos stay hidden even as you click through multiple videos.
5. Click the gear icon (`⚙`) in the popup anytime to open **Settings** and customize what gets hidden or view your study summary.

🛠️ Built With
HTML / CSS / JavaScript

🤝 Contributing
Feel free to open an issue or submit a pull request if you have ideas for new focus features (like Pomodoro timers or custom keyword blocking).