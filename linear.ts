export type Project = { id: string; name: string };
export type Ticket = { identifier: string; title: string; url: string; state: { type: string; name: string } };
const projects = `query Projects($after:String){items:projects(first:50, after:$after){nodes{id name} pageInfo{hasNextPage endCursor}}}`;
const categories = ["started", "unstarted", "backlog", "triage"];
const issues = `query Tickets($after:String,$project:ID!){items:issues(first:50,after:$after,filter:{project:{id:{eq:$project}},state:{type:{in:${JSON.stringify(categories)}}}}){nodes{identifier title url state{type name}} pageInfo{hasNextPage endCursor}}}`;
type Page<T> = {
	items: { nodes: T[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } };
};
class LinearError extends Error {}
const detail = `query TicketDescription($identifier:String!){issue(id:$identifier){description project{id}}}`;
async function request<T>(
	key: string,
	signal: AbortSignal,
	query: string,
	variables: Record<string, string | null | undefined>,
) {
	const response = await fetch("https://api.linear.app/graphql", {
		method: "POST",
		headers: { Authorization: key, "Content-Type": "application/json" },
		body: JSON.stringify({ query, variables }),
		signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
		redirect: "error",
		referrerPolicy: "no-referrer",
	});
	if (response.status === 401 || response.status === 403)
		throw new LinearError("Check your Linear API key and its read permissions.");
	if (response.status === 429) throw new LinearError("Linear rate limit reached. Try again later.");
	if (response.status >= 500)
		throw new LinearError(`Linear is unavailable (HTTP ${response.status}). Try again later.`);
	const result: { data?: T; errors?: { extensions?: { code?: string } }[] } = await response.json();
	if (result.errors?.some((e) => e.extensions?.code === "RATELIMITED"))
		throw new LinearError("Linear rate limit reached. Try again later.");
	if (result.errors?.some((e) => e.extensions?.code === "AUTHENTICATION_ERROR"))
		throw new LinearError("Linear rejected this key. Disconnect and enter a valid personal API key.");
	if (!response.ok || result.errors?.length || !result.data)
		throw new LinearError(`Linear rejected the request (HTTP ${response.status}).`);
	return result.data;
}
async function pages<T>(key: string, signal: AbortSignal, project?: string) {
	let after: string | null = null;
	const rows: T[] = [];
	for (;;) {
		const data: Page<T> = await request<Page<T>>(key, signal, project ? issues : projects, {
			after,
			project,
		});
		if (!data.items) throw new LinearError("Linear returned an incomplete list.");
		const { nodes, pageInfo } = data.items;
		rows.push(...nodes);
		if (!pageInfo.hasNextPage) return rows;
		if (!pageInfo.endCursor || after === pageInfo.endCursor) throw new LinearError("Could not load the next page.");
		after = pageInfo.endCursor;
	}
}
export async function listProjects(key: string, signal: AbortSignal) {
	return (await pages<Project>(key, signal)).sort((a, b) => a.name.localeCompare(b.name));
}
export async function listTickets(key: string, signal: AbortSignal, project: string) {
	if (!project) throw new LinearError("Choose a project.");
	return (await pages<Ticket>(key, signal, project)).filter(
		(t) => categories.includes(t.state.type) && /^https:\/\/linear\.app\//i.test(t.url),
	);
}
// Only return errors written here. Transport errors may contain sensitive request details.
export async function readLinear(key: string, project: string, identifier?: string) {
	const signal = AbortSignal.timeout(60000);
	try {
		if (!/^[!-~]+$/.test(key))
			throw new LinearError("Disconnect and paste only the personal API key, without spaces.");
		if (identifier) {
			const { issue } = await request<{
				issue: null | { description: string | null; project: null | { id: string } };
			}>(key, signal, detail, { identifier });
			if (!issue || issue.project?.id !== project)
				throw new LinearError("This ticket is no longer available in this project.");
			return { error: "", tickets: [], projects: [], description: issue.description ?? "" };
		}
		return {
			error: "",
			projects: project ? [] : await listProjects(key, signal),
			tickets: project ? await listTickets(key, signal, project) : [],
		};
	} catch (e) {
		const error =
			e instanceof LinearError
				? e.message
				: e instanceof Error && e.name === "TimeoutError"
					? "Linear timed out. Try refreshing."
					: e instanceof SyntaxError
						? "Linear returned an unexpected response."
						: "Your Pi server could not reach api.linear.app. Check its network or proxy.";
		return { projects: [], tickets: [], error };
	}
}
