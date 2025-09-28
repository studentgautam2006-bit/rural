# LearnRural (Offline-first Web App)

- **Accessible micro-lessons** with text-to-speech.
- **Interactive quizzes** with instant feedback; attempts saved offline.
- **Offline sync** queue for mentorship messages and quiz attempts.
- **Multilingual** (English, Hindi, Telugu) with language switcher.
- **Monthly live class** scheduler with local notification reminder.
- **Low bandwidth** friendly (PWA + caching; reduced-data media behavior).

## Run locally
1. Serve the folder with any static server to enable Service Worker and manifest.
   - Python: `python3 -m http.server 8000` from the repository root, then open `http://localhost:8000/LearnRural/`.
   - Or use your IDE live server.
2. Add to home screen via the Install button when prompted.

## Structure
- `index.html` UI and navigation
- `styles.css` basic responsive styles
- `app.js` logic: i18n, quizzes, TTS, IndexedDB outbox, schedule
- `sw.js` service worker cache-first
- `content/` sample lessons and quizzes
- `icons/` PWA icons (placeholders)

## Notes
- Replace placeholder icons with real PNGs (192x192, 512x512).
- For real sync, connect `attemptSync()` in `app.js` to your backend.
- Extend languages by adding keys in `content/*.json` and the UI `select`.
