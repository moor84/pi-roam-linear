import { imageLinks, Markdown } from "@earendil-works/elanor-markdown/react";
import { bool, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	CheckIcon,
	command,
	plugin,
	SheetFrame,
	useAction,
	useCommand,
	useHeld,
	usePageSlot,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { usePaneShown } from "@earendil-works/pi-roam/v1/web/layout";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	SessionParts,
	type SideCommandsProps,
	sidePart,
	useSessionSide,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useRef, useState } from "react";
import { LinearReader } from "./contract.ts";
import styles from "./linear.module.css";
import type { Ticket } from "./linear.ts";
import { messages } from "./messages.ts";
import { linearPlugin } from "./plugin.ts";
import { pollTickets } from "./poll.ts";
import { useScope } from "./scope.ts";

const web = plugin("local.linear");
const pane = web.sidePart<undefined>("pane");
const openLinear = {
	id: linearPlugin.id("open"),
	title: messages.message("open"),
	icon: CheckIcon,
	keys: ["mod+shift+l"],
};
// Mounted is transient per view. Only the preference is persisted, per person and device.
const Mounted = web.pageSlot<boolean>("mounted", { initial: false });
const Reopen = web.pageSlot<boolean>("reopen", { initial: false, stored: { version: 1, schema: bool() } });
function Commands({ session, open }: SideCommandsProps<undefined>) {
	useCommand(openLinear, () => open());
	const side = useSessionSide();
	const place = useScope(session);
	if (!side || !place) return null;
	const area = JSON.stringify([side.area, session]);
	return <Restore key={JSON.stringify([area, place.scope])} area={area} scope={place.scope} open={open} />;
}
function Restore({ area, scope, open }: { area: string; scope: string; open: SideCommandsProps<undefined>["open"] }) {
	const [mounted] = usePageSlot(Mounted, area);
	const [reopen, setReopen] = usePageSlot(Reopen, scope);
	const previous = useRef<boolean | undefined>(undefined);
	const restored = useRef(false);
	useEffect(() => {
		// A tab closing changes mounted while the session's commands still exist. Leaving
		// the session unmounts both, so navigation doesn't clear the preference.
		const was = previous.current;
		previous.current = mounted;
		if (mounted) {
			restored.current = true;
			if (was !== true) setReopen(true);
		} else if (was) {
			setReopen(false);
		} else if (!restored.current && reopen) {
			restored.current = true;
			open(undefined, { focus: false });
		}
	}, [mounted, reopen, setReopen, open]);
	return null;
}
export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	command(self, openLinear);
	self.contribute(SessionParts, [
		sidePart({
			token: pane,
			title: messages.message("title"),
			icon: CheckIcon,
			component: Linear,
			commands: Commands,
			keepMounted: true,
		}),
	]);
});
const CURRENT = ["current"] as const;
function Linear({ session }: SidePartProps<undefined>) {
	const side = useSessionSide();
	const [, mark] = usePageSlot(Mounted, JSON.stringify([side?.area, session]));
	useEffect(() => {
		mark(true);
		return () => mark(false);
	}, [mark]);
	const place = useScope(session);
	return place ? <ScopedLinear key={place.scope} {...place} /> : <div className={styles.panel}>Finding project…</div>;
}
function ScopedLinear({ scope, label }: { scope: string; label: string }) {
	const hold = useHeld(LinearReader, { scope }, CURRENT);
	const reader = hold.kind === "ready" ? hold.held : undefined;
	const { run, pending } = useAction(reader);
	const [error, setError] = useState("");
	const [confirm, setConfirm] = useState(false);
	if (!reader)
		return (
			<div className={styles.panel}>
				{hold.kind === "loading"
					? "Checking connection…"
					: hold.kind === "unavailable"
						? "Linear requires Pi owner access."
						: "Could not load Linear."}
			</div>
		);
	const { id, project } = reader.data.current;
	const forget = async () => {
		setError("");
		const result = await run((ctx) => reader.plain.forget({ id }, ctx));
		if (result.kind === "failed") setError("Could not remove the key. Check Pi’s vault and try again.");
		setConfirm(false);
	};
	return (
		<div className={styles.panel}>
			{error && <p role="alert">{error}</p>}
			{id ? (
				<>
					{confirm && id && (
						<div className={styles.confirm}>
							<p>
								Remove your saved Linear key and all project selections from Pi? This won’t revoke the key in
								Linear.
							</p>
							<button disabled={pending} type="button" onClick={forget}>
								Forget
							</button>
							<button type="button" onClick={() => setConfirm(false)}>
								Cancel
							</button>
						</div>
					)}
					<Projects
						key={id}
						id={id}
						selected={project}
						label={label}
						pending={pending}
						onProject={async (project) => {
							if (!id) return;
							setError("");
							const result = await run((ctx) => reader.plain.select({ id, project }, ctx));
							if (result.kind !== "done") setError("Could not save your project selection.");
						}}
						disconnect={() => {
							setError("");
							if (id) setConfirm(true);
						}}
					/>
				</>
			) : (
				<form
					onSubmit={async (event) => {
						event.preventDefault();
						if (pending) return;
						const form = event.currentTarget;
						const field = form.elements.namedItem("token") as HTMLInputElement;
						const key = field.value.trim();
						field.value = "";
						setError("");
						setConfirm(false);
						if (!key) return;
						const result = await run((ctx) => reader.plain.remember({ key }, ctx));
						setError(
							result.kind === "done"
								? result.value
								: "Could not save the key. Check Pi’s vault settings and try again.",
						);
					}}
				>
					<h3>Connect to Linear</h3>
					<p>Use a read-only personal API key from Linear → Settings → Security &amp; access.</p>
					<input
						required
						disabled={pending}
						maxLength={512}
						type="password"
						name="token"
						aria-label="Linear personal API key"
						placeholder="Personal API key"
						autoComplete="off"
					/>
					<div className={styles.notice}>
						<strong>How your key is stored</strong>
						<p>
							Pi checks the key with Linear, then saves it in Pi’s encrypted vault for your account. The plugin
							doesn’t store it in your browser.
						</p>
						<p>
							Next time, Pi reconnects automatically and opens the project saved for this folder or Pi project.
							Choose <strong>Forget credentials</strong> to remove the saved key and all project selections from
							Pi.
						</p>
					</div>
					<button disabled={pending} type="submit">
						{pending ? "Connecting…" : "Save and connect"}
					</button>
				</form>
			)}
		</div>
	);
}
const NO_READ = [] as const;
function useRows(id: string, project = "") {
	const hold = useHeld(LinearReader, { scope: "read" }, NO_READ);
	const reader = hold.kind === "ready" ? hold.held : undefined;
	const { overlap, pending } = useAction(reader);
	const shown = usePaneShown() || !project;
	const [data, setData] = useState<{
		projects: readonly import("./linear.ts").Project[];
		tickets: readonly Ticket[];
		error: string;
	}>();
	const [version, setVersion] = useState(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: version requests fresh data
	useEffect(() => {
		if (!reader) {
			setData(undefined);
			return;
		}
		if (project && !shown) return;
		let active = true;
		async function load() {
			if (!reader) return;
			const result = await overlap((ctx) => reader.plain.read({ id, project }, ctx));
			if (!active) return;
			const next =
				result.kind === "done"
					? result.value
					: { projects: [], tickets: [], error: "Pi could not complete the request. Try refreshing the pane." };
			setData((previous) => (next.error && previous && project ? { ...previous, error: next.error } : next));
		}
		const stop = project ? pollTickets(document, load) : undefined;
		if (!project) void load();
		return () => {
			active = false;
			stop?.();
		};
	}, [id, project, reader, overlap, version, shown]);
	const error =
		hold.kind === "unavailable"
			? "Linear requires Pi owner access."
			: hold.kind === "failed"
				? "Pi could not load the Linear plugin."
				: data?.error;
	return {
		projects: error ? undefined : data?.projects,
		tickets: reader ? data?.tickets : undefined,
		pending,
		error,
		refresh: () => setVersion((v) => v + 1),
	};
}
type Access = { id: string; disconnect: () => void };
function Projects({
	id: connection,
	disconnect,
	selected: id,
	label,
	pending,
	onProject,
}: Access & { selected: string; label: string; pending: boolean; onProject: (project: string) => void }) {
	const { projects: rows, error, refresh } = useRows(connection);

	return (
		<>
			{rows?.length ? (
				<>
					{" "}
					<select
						disabled={pending}
						aria-label="Linear project"
						value={rows.some((p) => p.id === id) ? id : ""}
						onChange={(event) => {
							onProject(event.target.value);
						}}
					>
						<option value="">Choose a Linear project…</option>
						{rows.map((p) => (
							<option key={p.id} value={p.id}>
								{p.name}
							</option>
						))}
					</select>
					<div className={styles.hint}>
						{id && rows.some((p) => p.id === id) ? "Saved for" : "Choose once for"} {label}
					</div>
				</>
			) : (
				<p aria-live="polite">{error || (rows ? "No accessible projects." : "Loading projects…")}</p>
			)}
			{rows?.some((p) => p.id === id) ? (
				<Tickets id={connection} key={id} project={id} disconnect={disconnect} />
			) : (
				<div>
					<button type="button" onClick={refresh}>
						Refresh projects
					</button>
					<button type="button" onClick={disconnect}>
						Forget credentials
					</button>
				</div>
			)}
		</>
	);
}
function Tickets({ id: connection, project, disconnect }: Access & { project: string }) {
	const { tickets: rows, error, refresh, pending } = useRows(connection, project);
	const sheet = useSheet();
	const [ticket, setTicket] = useState<Ticket>();
	function preview(value: Ticket) {
		setTicket(value);
		sheet.open("description", { ended: () => setTicket(undefined) });
	}
	return (
		<>
			<div>
				<button
					type="button"
					disabled={pending}
					title="Auto-refreshes every minute while visible"
					onClick={refresh}
				>
					{pending ? "Refreshing…" : "Refresh"}
				</button>
				<button type="button" onClick={disconnect}>
					Forget credentials
				</button>
			</div>
			{ticket && sheet.isOpen("description") ? (
				<SheetFrame onClose={sheet.close} title={`${ticket.identifier} · ${ticket.state.name}`}>
					<Description id={connection} project={project} ticket={ticket} />
				</SheetFrame>
			) : null}
			{error && rows?.length ? <p aria-live="polite">Showing previous tickets. {error}</p> : null}
			{rows?.length ? (
				<>
					<Group preview={preview} title="In progress" rows={rows.filter((t) => t.state.type === "started")} />
					<Group preview={preview} title="Todo" rows={rows.filter((t) => t.state.type === "unstarted")} />
					<Group preview={preview} title="Backlog" rows={rows.filter((t) => t.state.type === "backlog")} />
					<Group preview={preview} title="Triage" rows={rows.filter((t) => t.state.type === "triage")} />
				</>
			) : (
				<p aria-live="polite">{error || (rows ? "No open tickets in this project." : "Loading tickets…")}</p>
			)}
		</>
	);
}
function Group({ title, rows, preview }: { title: string; rows: Ticket[]; preview: (ticket: Ticket) => void }) {
	if (!rows.length) return null;
	return (
		<section className={styles.group}>
			<h3>
				{title} <span className={styles.count}>{rows.length}</span>
			</h3>
			{rows.map((t) => (
				<article key={t.identifier} className={styles.card}>
					<div className={styles.meta}>
						<span className={styles.id}>{t.identifier}</span>
						<span className={t.state.type === "started" ? styles.active : styles.todo}>{t.state.name}</span>
						<span className={styles.arrow} aria-hidden="true">
							›
						</span>
					</div>
					<button
						type="button"
						className={styles.link}
						aria-haspopup="dialog"
						aria-label={`${t.identifier}: ${t.title}`}
						onClick={() => preview(t)}
					>
						{t.title}
					</button>
				</article>
			))}
		</section>
	);
}
function Description({ ticket, id, project }: { ticket: Ticket; id: string; project: string }) {
	const hold = useHeld(LinearReader, { scope: "read" }, NO_READ);
	const reader = hold.kind === "ready" ? hold.held : undefined;
	const { overlap } = useAction(reader);
	const [result, setResult] = useState<{ description?: string; error: string }>();
	const [attempt, retry] = useState(0);
	const identifier = ticket.identifier;
	// biome-ignore lint/correctness/useExhaustiveDependencies: attempt retries failed reads
	useEffect(() => {
		if (!reader) return;
		let current = true;
		setResult(undefined);
		overlap((ctx) => reader.plain.read({ id, project, identifier }, ctx)).then((reply) => {
			if (current) setResult(reply.kind === "done" ? reply.value : { error: "Could not load the description." });
		});
		return () => {
			current = false;
		};
	}, [id, project, identifier, reader, overlap, attempt]);
	return (
		<div className={styles.detail} data-selectable="">
			<h2>
				<a href={ticket.url} target="_blank" rel="noopener noreferrer" title="Open in Linear">
					{ticket.title} <span aria-hidden="true">↗</span>
				</a>
			</h2>
			{hold.kind === "failed" || hold.kind === "unavailable" ? (
				<p>Linear connection unavailable.</p>
			) : !result ? (
				<p aria-live="polite">Loading description…</p>
			) : result.error ? (
				<div>
					<p role="alert">{result.error}</p>
					<button type="button" onClick={() => retry((n) => n + 1)}>
						Retry
					</button>
				</div>
			) : result.description?.trim() ? (
				<Markdown text={result.description} components={imageLinks} breaks />
			) : (
				<p>No description provided.</p>
			)}
		</div>
	);
}
