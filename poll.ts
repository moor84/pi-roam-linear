// Schedule after completion so a slow request can't stack up more reads.
export function pollTickets(
	page: Pick<Document, "hidden" | "addEventListener" | "removeEventListener">,
	read: () => Promise<void>,
) {
	let stopped = false,
		busy = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	async function refresh() {
		clearTimeout(timer);
		if (stopped || page.hidden || busy) return;
		busy = true;
		try {
			await read();
		} finally {
			busy = false;
			if (!stopped && !page.hidden) timer = setTimeout(refresh, 60000);
		}
	}
	page.addEventListener("visibilitychange", refresh);
	void refresh();
	return () => {
		stopped = true;
		clearTimeout(timer);
		page.removeEventListener("visibilitychange", refresh);
	};
}
