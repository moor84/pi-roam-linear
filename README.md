# Linear

In a session, press **⌘⇧L** (Ctrl+Shift+L off Mac) or choose **+ → Linear** on the tab strip. Opening Linear enables automatic reopening for this Pi project or folder on this device. Close its tab to disable automatic reopening. Switching tabs does not count as closing. Enter a read-only Linear personal API key and choose **Save and connect**, then select a project. Tickets refresh every minute while visible and when you return to the pane.

The owner-only pane sends the key to your Pi server once via an untraced method. Pi checks it against Linear before storing it in the active encrypted vault. Each owner has a separate connection. The plugin stores the opaque vault reference, connection ID and Linear project mapping for each Pi project (or machine and working folder outside a project, falling back to session if neither is available) on the server. It never sends saved keys back to the browser. Closing the pane does not disconnect. **Forget credentials** removes the saved key and project selection from Pi. Revoke a key in Linear itself to invalidate it, including any copies in backups.

Click a card to read its description, fetched on demand. Click the title in the dialog to open Linear.

The panel groups issues into In progress, Todo, Backlog and Triage by Linear workflow category. Canceled and completed issues are excluded.

Run `npm test` with Pi Roam dev dependencies installed. The account lifecycle test uses a test Pi server with an in-memory stand-in for the Secrets service and mocked Linear responses.
