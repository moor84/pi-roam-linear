import assert from "node:assert/strict";
import { test } from "node:test";
import { listTickets, readLinear } from "../linear.ts";

test("scopes both pages to the project and keeps only active tickets with Linear links", async (t) => {
	let count = 0;
	t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
		assert.equal(url, "https://api.linear.app/graphql");
		const { query, variables } = JSON.parse(String(init.body));
		assert.deepEqual(variables, { project: "abc", after: count ? "next" : null });
		assert.doesNotMatch(query, /description/);
		assert.match(query, /project:\{id:\{eq:\$project/);
		assert.ok(query.includes('in:["started","unstarted","backlog","triage"]'));
		count++;
		const nodes = (count === 1 ? ["started", "completed", "backlog", "triage"] : ["unstarted", "canceled"]).map(
			(type) => ({ state: { type }, url: "https://linear.app/team/issue/T-1" }),
		);
		nodes.push({ state: { type: "started" }, url: "javascript:bad()" });
		return Response.json({ data: { items: { nodes, pageInfo: { hasNextPage: count === 1, endCursor: "next" } } } });
	});
	const rows = await listTickets("test", new AbortController().signal, "abc");
	assert.deepEqual(
		rows.map((t) => t.state.type),
		["started", "backlog", "triage", "unstarted"],
	);
});
test("rejects unauthorized requests without exposing response content", async (t) => {
	t.mock.method(globalThis, "fetch", async () => new Response("private", { status: 401 }));
	await assert.rejects(
		listTickets("test", new AbortController().signal, "abc"),
		/Check your Linear API key and its read permissions\.$/,
	);
});
test("loads Markdown on demand and handles empty or moved issues", async (t) => {
	let description: string | null = "**Ready**\n- first";
	t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
		const { query, variables } = JSON.parse(String(options.body));
		assert.match(query, /issue\(id:\$identifier\)/);
		assert.deepEqual(variables, { identifier: "TEAM-1" });
		return Response.json({ data: { issue: { description, project: { id: "abc" } } } });
	});
	assert.equal((await readLinear("test", "abc", "TEAM-1")).description, description);
	const moved = await readLinear("test", "different", "TEAM-1");
	assert.ok(moved.error);
	assert.equal(moved.description, undefined);
	description = null;
	assert.equal((await readLinear("test", "abc", "TEAM-1")).description, "");
});
