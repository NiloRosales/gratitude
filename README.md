# GRATITUDE

A quiet nightly journal for three things you are grateful for.

Open it on your phone, add it to the Home Screen, and spend two minutes with it in the evening. Entries stay on this device in IndexedDB and a localStorage mirror. There is no account and nothing is sent to a server.

## Use

- **Today** shows the current local date and three fields. Typing saves automatically. A small × clears a filled line.
- **Calendar** lets you browse any month and read what was written. Past days stay read-only; today can be opened for editing on the Today tab.
- **Back up** and **Restore** sit quietly at the bottom of Calendar. A backup downloads as `gratitude-backup-YYYY-MM-DD.json`.

Dates are stored as local `YYYY-MM-DD` keys so a late evening never slips to the next UTC day. If the app stays open past midnight, yesterday locks automatically.

## Add to an iPhone Home Screen

1. Open the published link in Safari.
2. Tap Share.
3. Tap **Add to Home Screen**.
4. Confirm the name **GRATITUDE**.

## Develop

```bash
npm test
npm run build
npm start
```

Then open `http://127.0.0.1:4173`.
