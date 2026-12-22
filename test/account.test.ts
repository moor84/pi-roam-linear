import assert from "node:assert/strict";
import { test } from "node:test";
import { BACKGROUND_CONTEXT as context, defineFacet, until } from "@earendil-works/pi-roam/v1";
import { Secrets } from "@earendil-works/pi-roam/v1/server/secrets";
import { kindServer, within } from "@earendil-works/pi-roam/v1/testing";
import { AccountKind, LinearReader } from "../contract.ts";
import server from "../server.ts";

test("remembers a validated key and project, and forgets both", async (t) => {
	// The test server has no vault directory. Use a disposable in-memory Secrets implementation.
	const values = new Map<string, Uint8Array>();
	const unused = () => {
		throw Error("Unexpected vault operation");
	};
	const secrets = {
		name: "pi.secrets",
		facet: defineFacet((host) =>
			host.serve(
				Secrets,
				() => ({
					put: async ({ thing, value }) => {
						values.set(thing, value.slice());
						return "test-token";
					},
					get: async ({ thing, token }) => {
						assert.equal(token, "test-token");
						return values.get(thing)?.slice() ?? unused();
					},
					remove: async ({ thing }) => {
						values.delete(thing);
						return null;
					},
					replace: unused,
					keepOnly: unused,
					seal: unused,
					unseal: unused,
					stageRecoveryKey: unused,
					unstageRecoveryKey: unused,
				}),
				{ untraced: true },
			),
		),
	};
	const k = await kindServer({ name: "local.linear", root: process.cwd(), server }, AccountKind, context, [secrets]);
	t.after(() => k.close());
	const principal = await k.person("Test");
	await k.things.setOwner({ person: principal.person, owner: true }, context);
	t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
		assert.equal(new Headers(options.headers).get("Authorization"), "test-key");
		return Response.json({ data: { items: { nodes: [], pageInfo: { hasNextPage: false } } } });
	});
	await k.host.root(
		async (ctx) => {
			const reader = await ctx.get(LinearReader, { scope: "project:first" });
			assert.equal(await reader.remember({ key: "test-key" }, ctx), "");
			await until(reader.current, (x) => !!x.id, within("saved", ctx));
			const id = reader.current.value.id;
			const second = await ctx.get(LinearReader, { scope: "folder:second" });
			await second.select({ id, project: "def" }, ctx);
			await reader.select({ id, project: "abc" }, ctx);
			await until(reader.current, (x) => x.project === "abc", within("selected", ctx));
		},
		context,
		{ principal },
	);
	assert.equal(values.size, 1);
	await k.reload();
	const other = await k.person("Other");
	await k.things.setOwner({ person: other.person, owner: true }, context);
	await k.host.root(
		async (ctx) => {
			const reader = await ctx.get(LinearReader, { scope: "project:first" });
			assert.equal(reader.current.value.id, "");
		},
		context,
		{ principal: other },
	);
	await k.host.root(
		async (ctx) => {
			const reader = await ctx.get(LinearReader, { scope: "project:first" });
			const { id, project } = reader.current.value;
			assert.equal(project, "abc");
			const second = await ctx.get(LinearReader, { scope: "folder:second" });
			assert.equal(second.current.value.project, "def");
			const third = await ctx.get(LinearReader, { scope: "project:third" });
			assert.equal(third.current.value.project, "");
			await second.select({ id, project: "" }, ctx);
			await until(second.current, (x) => !x.project, within("cleared", ctx));
			assert.equal(reader.current.value.project, "abc");
			assert.equal((await reader.read({ id, project }, ctx)).error, "");
			await reader.forget({ id }, ctx);
			await until(reader.current, (x) => !x.id, within("forgotten", ctx));
			assert.equal(values.size, 0);
			assert.ok((await reader.read({ id, project }, ctx)).error);
		},
		context,
		{ principal },
	);
});
