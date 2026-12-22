import assert from "node:assert/strict";
import { test } from "node:test";
import { pollTickets } from "../poll.ts";

test("loads immediately, waits a minute after completion, pauses, resumes and stops", async (t) => {
	t.mock.timers.enable({ apis: ["setTimeout"] });
	const page = Object.assign(new EventTarget(), { hidden: false });
	let calls = 0;
	const stop = pollTickets(page, async () => {
		calls++;
	});
	assert.equal(calls, 1);
	t.mock.timers.tick(60000);
	assert.equal(calls, 1);
	await Promise.resolve();
	t.mock.timers.tick(59999);
	assert.equal(calls, 1);
	t.mock.timers.tick(1);
	assert.equal(calls, 2);
	await Promise.resolve();
	page.hidden = true;
	page.dispatchEvent(new Event("visibilitychange"));
	t.mock.timers.tick(120000);
	assert.equal(calls, 2);
	page.hidden = false;
	page.dispatchEvent(new Event("visibilitychange"));
	assert.equal(calls, 3);
	stop();
	await Promise.resolve();
	t.mock.timers.tick(120000);
	page.dispatchEvent(new Event("visibilitychange"));
	assert.equal(calls, 3);
});
