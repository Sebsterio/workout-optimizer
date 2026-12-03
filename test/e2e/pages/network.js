// Records the API traffic of a page so specs can assert on requests and wait for responses.
export class ApiLog {
	constructor(page) {
		this.page = page;
		this.entries = []; // { method, path, status }
		page.on("response", (res) => {
			const url = new URL(res.url());
			if (!url.pathname.startsWith("/api/")) return;
			this.entries.push({ method: res.request().method(), path: url.pathname, status: res.status() });
		});
	}

	// Resolves with the response of the next (or an already seen) call, e.g. waitFor("POST", "/api/log/entry")
	async waitFor(method, path, { timeout = 10_000 } = {}) {
		const deadline = Date.now() + timeout;
		for (;;) {
			const found = this.find(method, path);
			if (found) return found;
			if (Date.now() > deadline) throw new Error(`No ${method} ${path} seen. Saw: ${this.summary()}`);
			await this.page.waitForResponse((r) => new URL(r.url()).pathname === path, { timeout: 1000 }).catch(() => {});
		}
	}

	find(method, path) {
		return this.entries.find((e) => e.method === method && e.path === path);
	}

	count(method, path) {
		return this.entries.filter((e) => e.method === method && e.path === path).length;
	}

	paths(prefix) {
		return this.entries.filter((e) => e.path.startsWith(prefix));
	}

	summary() {
		return this.entries.map((e) => `${e.method} ${e.path} ${e.status}`).join(", ");
	}
}
