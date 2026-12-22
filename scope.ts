import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { useLocate, useThing, useThings } from "@earendil-works/pi-roam/v1/web";

const LOCATION = ["location"] as const;
// A Pi project remains the same across folder changes and worktrees. Outside
// a project use the agent's placed path, never a display name or a shell's cwd.
export function useScope(session: SessionId) {
	const place = useLocate({ kind: "workspace", workspace: session });
	const project = place.kind === "ready" ? place.path.findLast((step) => step.kind === Project.name) : undefined;
	const agents = useThings(session, { kind: AgentKind });
	const nearest = agents.kind === "ready" ? agents.rows.at(-1) : undefined;
	const own = nearest?.from === null ? idOf(AgentKind, nearest) : undefined;
	const agent = useThing(AgentKind, session, project ? undefined : own, LOCATION);
	if (place.kind === "loading") return;
	if (project) return { scope: `project:${project.workspace}`, label: "this Pi project" };
	if (agents.kind === "loading" || (own && agent.kind === "loading")) return;
	const location = agent.kind === "ready" ? agent.held.data.location : null;
	if (location)
		return { scope: `folder:${JSON.stringify([location.machine, location.folder])}`, label: "this folder" };
	return { scope: `session:${session}`, label: "this session" };
}
