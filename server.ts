import {
	arr,
	defineFacet,
	type FacetHost,
	json,
	method,
	obj,
	PersonId,
	type PiRoamPrincipal,
	query,
	str,
	ThingId,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { admitOwner, OneThing, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import { AccountKind, LinearReader } from "./contract.ts";
import { readLinear } from "./linear.ts";
import { linearPlugin } from "./plugin.ts";

const columns = { person: PersonId, thing: ThingId, token: str(), id: str(), project: str() };
const Accounts = linearPlugin.table("accounts-store", { version: 1, columns, key: ["person"] });
// Never expose store rows to the page. Only the authenticated person's public fields cross the remote.
const preferences = { person: PersonId, choices: arr(obj({ scope: str(), project: str() })) };
const Preferences = linearPlugin.table("preferences", {
	version: 1,
	columns: { person: PersonId, choices: json(preferences.choices, { version: 1 }) },
	key: ["person"],
});
const Store = linearPlugin.local("store", {
	version: 2,
	params: {},
	members: {
		entries: arr(obj(columns)),
		preferences: arr(obj(preferences)),
		remember: method(obj({ person: PersonId, key: str() }), str()),
		forget: method(obj({ person: PersonId, id: str() })),
		select: method(obj({ person: PersonId, id: str(), scope: str(), project: str() })),
	},
});
export default defineFacet((host: FacetHost<PiRoamPrincipal>) => {
	thingServer(host, AccountKind, { implement: () => ({}) });
	host.serve(
		LinearReader,
		({ scope }, principal, _admitted, self) => {
			if (principal.kind !== "person") throw Error("Owner required");
			const { person } = principal;
			const store = self.get(Store, {});
			const secrets = self.get(Secrets, {});
			return {
				current: self.derive([store.entries, store.preferences], ([entries, prefs]) => {
					const row = entries.find((r) => r.person === person);
					// Do not guess which folder owned a legacy global selection.
					const choices = prefs.find((r) => r.person === person)?.choices;
					return { id: row?.id ?? "", project: choices?.find((c) => c.scope === scope)?.project ?? "" };
				}),
				remember: (args, ctx) => store.remember({ ...args, person }, ctx),
				forget: (args, ctx) => store.forget({ ...args, person }, ctx),
				select: (args, ctx) => store.select({ ...args, person, scope }, ctx),
				read: async ({ id, project, identifier }, ctx) => {
					const row = store.entries.value.find((r) => r.person === person);
					if (!row || row.id !== id)
						return { error: "Connection changed. Reconnect to Linear.", projects: [], tickets: [] };
					try {
						return await withSecret(
							secrets,
							{ thing: row.thing, token: row.token },
							(bytes) => readLinear(new TextDecoder().decode(bytes), project, identifier),
							ctx,
						);
					} catch {
						return {
							error: "Could not unlock this key. Check Pi’s vault or forget credentials and reconnect.",
							projects: [],
							tickets: [],
						};
					}
				},
			};
		},
		{ admit: admitOwner, untraced: true },
	);
	host.serve(
		Store,
		(_, self) => {
			const rows = self.table(Accounts);
			const prefs = self.table(Preferences);
			const secrets = self.get(Secrets, {});
			const anchor = self.get(OneThing, { kind: AccountKind.name }).thing;
			const entries = self.query(rows, query(Accounts), 10000);
			return {
				entries,
				preferences: self.query(prefs, query(Preferences), 10000),
				remember: async ({ key, person }, ctx) => {
					const thing = anchor.value;
					if (!thing) return "Credential storage is not ready. Retry in a moment.";
					const check = await readLinear(key, "");
					if (check.error) return check.error;
					const value = new TextEncoder().encode(key);
					try {
						const token = await secrets.put({ thing, value }, ctx);
						const id = uuidv7();
						const saved = await self.tx(async (tx) => {
							if (await tx.get(rows, { person })) return false;
							tx.put(rows, { person, thing, token, id, project: "" });
							return true;
						}, ctx);
						if (!saved) {
							await secrets.remove({ thing, token }, ctx);
							return "A connection already exists. Forget it before changing accounts.";
						}
						return "";
					} finally {
						value.fill(0);
					}
				},
				forget: async ({ id, person }, ctx) => {
					const row = await self.tx((tx) => tx.get(rows, { person }), ctx);
					if (row && row.id === id) {
						await secrets.remove({ thing: row.thing, token: row.token }, ctx);
						await self.tx(async (tx) => {
							if ((await tx.get(rows, { person }))?.id === id) {
								tx.delete(rows, { person });
								if (await tx.get(prefs, { person })) tx.delete(prefs, { person });
							}
						}, ctx);
					}
					return null;
				},
				select: async ({ id, project, person, scope }, ctx) => {
					await self.tx(async (tx) => {
						const row = await tx.get(rows, { person });
						if (!row || row.id !== id) return;
						const previous = await tx.get(prefs, { person });
						const choices = (previous?.choices ?? []).filter((c) => c.scope !== scope);
						if (project) choices.push({ scope, project });
						tx.put(prefs, { person, choices });
						if (row.project) tx.put(rows, { ...row, project: "" });
					}, ctx);
					return null;
				},
			};
		},
		{ untraced: true },
	);
});
