import { arr, method, obj, opt, Server, str } from "@earendil-works/pi-roam/v1";
import { linearPlugin } from "./plugin.ts";
export const AccountKind = linearPlugin.thing("accounts", {
	version: 1,
	seed: { name: "Linear connections", input: {} },
	input: obj({}),
	ticks: {},
});
export const Connection = obj({ id: str(), project: str() });
export const operations = {
	remember: method(obj({ key: str({ min: 1, max: 512 }) }), str()),
	forget: method(obj({ id: str() })),
	select: method(obj({ id: str(), project: str({ max: 128 }) })),
	read: method(
		obj({ id: str(), project: str({ max: 128 }), identifier: opt(str({ min: 1, max: 160 })) }),
		obj({
			description: opt(str()),
			error: str(),
			projects: arr(obj({ id: str(), name: str() })),
			tickets: arr(obj({ identifier: str(), title: str(), url: str(), state: obj({ name: str(), type: str() }) })),
		}),
	),
};
export const LinearReader = linearPlugin.remote("connection", {
	version: 3,
	params: { scope: str({ min: 1, max: 32000 }) },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { current: Connection },
	methods: operations,
});
