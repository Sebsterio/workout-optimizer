// A tiny in-memory POST /api/sync on MSW: per-record last-write-wins by stamp, a revision counter and a cursor, the way
// ADR 0020's addendum describes the server, so the sync service can be tested against realistic answers.
//
//   const { fake, msw } = fakeSyncServer();   // call at the top of a test file
//   fake.requests           every request body received, in order (already validated against the strict SyncRequest)
//   fake.pushes()           the requests that carried changes
//   fake.sizes              the UTF-8 byte length of each request body
//   fake.records            Map "<type>:<id>" -> the stored change with its rev
//   fake.seed(change)       stores a change as if another device had pushed it (bypasses last-write-wins, gets a new rev)
//   fake.pageSize           most changes per response (default SYNC_LIMITS.pullMaxChanges)
//   fake.beforeRespond      async hook run with (request, index) before the answer is computed (to edit data or block)
//   fake.inflight/maxInflight  concurrent requests now / at most
//   msw                     the MSW server; `msw.use(http.post("*/api/sync", ...))` overrides the fake for one test
import { SYNC_LIMITS, SyncRequest, isNewer } from "@workout-optimizer/shared";
import type { Change, ChangeRef, PulledChange } from "@workout-optimizer/shared";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";

type Request = ReturnType<typeof SyncRequest.parse>;

export class FakeSyncServer {
	requests: Request[] = [];
	sizes: number[] = [];
	records = new Map<string, PulledChange>();
	counter = 0;
	pageSize: number = SYNC_LIMITS.pullMaxChanges;
	beforeRespond?: (request: Request, index: number) => Promise<void> | void;
	inflight = 0;
	maxInflight = 0;

	reset(): void {
		this.requests = [];
		this.sizes = [];
		this.records = new Map();
		this.counter = 0;
		this.pageSize = SYNC_LIMITS.pullMaxChanges;
		this.beforeRespond = undefined;
		this.inflight = 0;
		this.maxInflight = 0;
	}

	pushes(): Request[] {
		return this.requests.filter((r) => r.changes.length > 0);
	}

	seed(change: Change): void {
		this.records.set(`${change.type}:${change.id}`, {
			...change,
			rev: ++this.counter,
		} as PulledChange);
	}

	handle = async ({ request }: { request: globalThis.Request }) => {
		const text = await request.text();
		const parsed = SyncRequest.safeParse(JSON.parse(text));
		if (!parsed.success) {
			// A malformed request is the client's bug: say what is wrong so the failing test shows it.
			return HttpResponse.json(
				{ error: { message: "invalid sync request", issues: parsed.error.issues } },
				{ status: 400 }
			);
		}
		const body = parsed.data;
		const index = this.requests.length;
		this.requests.push(body);
		this.sizes.push(new TextEncoder().encode(text).length);
		this.inflight++;
		this.maxInflight = Math.max(this.maxInflight, this.inflight);
		try {
			await this.beforeRespond?.(body, index);

			const accepted: ChangeRef[] = [];
			const ignored: ChangeRef[] = [];
			for (const change of body.changes) {
				const key = `${change.type}:${change.id}`;
				const ref = { type: change.type, id: change.id, hlc: change.hlc };
				if (isNewer(change.hlc, this.records.get(key)?.hlc)) {
					this.records.set(key, { ...change, rev: ++this.counter } as PulledChange);
					accepted.push(ref);
				} else {
					ignored.push(ref);
				}
			}

			// A cursor beyond the user's counter starts again from 0 (so the answer's cursor can be lower).
			const after = body.cursor > this.counter ? 0 : body.cursor;
			const later = [...this.records.values()]
				.filter((r) => r.rev > after)
				.sort((a, b) => a.rev - b.rev);
			const page = later.slice(0, this.pageSize);
			return HttpResponse.json({
				accepted,
				ignored,
				changes: page,
				cursor: page.length > 0 ? page[page.length - 1]!.rev : after,
				more: later.length > page.length,
			});
		} finally {
			this.inflight--;
		}
	};
}

export function fakeSyncServer() {
	const fake = new FakeSyncServer();
	const msw = setupServer(http.post("*/api/sync", fake.handle));
	beforeAll(() => msw.listen({ onUnhandledRequest: "error" }));
	beforeEach(() => fake.reset());
	afterEach(() => msw.resetHandlers());
	afterAll(() => msw.close());
	return { fake, msw };
}
