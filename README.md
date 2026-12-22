# Linear for Pi Roam

Browse [Linear](https://linear.app) issues alongside a Pi Roam conversation. Pick a Linear project once and the panel remembers it for other sessions in the same Pi project or working folder.

<img src="docs/linear-panel.png" width="491" alt="Linear panel in Pi Roam showing the Agnes project with In Progress and Backlog ticket cards">

## Install

With Pi Roam running and the `pi-roam` CLI on your path, clone the repository and install it as a local plugin:

```sh
git clone https://github.com/moor84/pi-roam-linear.git
cd pi-roam-linear
pi-roam plugin install "$PWD"
```

Keep the cloned folder in place. The plugin is named **Linear** (`local.linear`) and targets Pi Roam 1.10.0. You need a Pi owner account to connect to Linear.

## Connect

1. In Linear, open **Settings → Security & access** and create a personal API key with read-only access to the teams you need.
2. In a Pi Roam coding session, choose **+ → Linear** on the tab strip, or press **⌘⇧L** on macOS (**Ctrl+Shift+L** elsewhere).
3. Paste the key into the panel, choose **Save and connect**, and select a Linear project.

## Use the panel

- **Browse issues.** Cards show the issue ID, title, and workflow status. The panel groups them by Linear's In Progress, Todo, Backlog, and Triage categories. Empty groups, completed issues, and canceled issues are hidden.
- **Read descriptions.** Click a card to preview its Markdown description. Click the title in the dialog to open the issue in Linear.
- **Stay up to date.** The panel refreshes every minute while visible and when you return to it. Choose **Refresh** to check immediately.
- **Change the default project.** Pick another project in the dropdown. The selection applies to new and existing sessions in that Pi project. Outside a Pi project, the plugin uses the machine and working folder, or just the session if no folder is available.
- **Control automatic opening.** Leave the tab open to reopen it in future sessions for that project or folder on this device. Close it with **×** to stop automatic opening. Closing the tab does not disconnect Linear.

## Credentials and privacy

Pi's server validates the key against Linear before saving it in Pi's encrypted vault. Each Pi owner has a separate connection. The plugin stores a vault reference and project preferences on the server, not a plaintext key in the browser or repository. Saved keys are never sent back to the browser. The plugin only reads Linear data; it does not modify issues.

Choose **Forget credentials** to remove your saved key and all your project mappings from Pi. To invalidate the key itself, revoke it in Linear.

## Development

With the Pi Roam development dependencies available, run `npm test` for the server and polling tests. They use mocked Linear responses and an in-memory stand-in for Pi's vault, so no personal API key is required.

For just the API and polling tests, run the following with a Node.js version that supports TypeScript directly:

```sh
node --test test/linear.test.ts test/poll.test.ts
```
