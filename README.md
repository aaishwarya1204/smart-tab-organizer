# Smart Tab Organizer

A privacy-first Chrome Extension (Manifest V3) that analyzes your open browser tabs, suggests intelligent cross-website groups in an interactive preview, and organizes them into native colored Chrome Tab Groups.

## Features

- **Smart Cross-Website Grouping:** Clusters related tabs across different websites using topic detection, keyword extraction, and domain signals.
- **Interactive Preview Before Applying:** Rename groups, check/uncheck groups, create custom groups, or move tabs between groups before anything changes in Chrome.
- **Native Chrome Tab Groups:** Moves related tabs together and creates colored, collapsible Chrome Tab Groups while preserving pinned tabs and never closing any tab.
- **Saved Memory & Preferences:** Remembers your custom website-to-group assignments and collapse preference locally via `chrome.storage.local`.
- **Recent Activity Ranking:** Prioritizes your most recently accessed tabs and groups automatically using `tab.lastAccessed`.
- **One-Click Ungroup All:** Safely dissolves tab groups in the current window at any time.
- **100% Local & Private:** Uses minimal permissions (`tabs`, `tabGroups`, `storage`) with no external servers or tracking.

## Project Structure

```text
smart-tab-organizer/
├── manifest.json   # Manifest V3 configuration & minimal permissions
├── popup.html      # Extension popup layout
├── popup.css       # Popup styling & Chrome group color indicators
├── popup.js        # State-driven UI controller & Chrome Tabs/Storage APIs
├── grouper.js      # Modular grouping & recency-ranking engine
└── icons/          # Extension icons (16x16, 48x48, 128x128)
```

## Installation (Load Unpacked in Chrome)

1. Clone or download this repository.
2. Open Google Chrome and go to `chrome://extensions/`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `smart-tab-organizer` folder.
5. Pin **Smart Tab Organizer** from the Chrome Extensions toolbar and click it to organize your tabs!

## Tech Stack

- HTML5, CSS3, Vanilla JavaScript (ES6+)
- Chrome Extension Manifest V3
- Chrome Tabs API, TabGroups API, and Storage API
