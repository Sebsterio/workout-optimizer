// Signing in and out, and deleting the account, with the local data (the successors of the Redux logout and
// closeAccount thunk tests: #36 sign-out failures, #44 absolute paths, the delete flow).
import { db } from "@/data/db.ts";
import { getMode } from "@/data/meta.ts";
import { saveProgram } from "@/data/programs.ts";
import { startSync } from "@/sync/sync-service.ts";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";

import Account from "@/containers/account";

import { FakeSyncServer } from "../unit/support/fake-sync-server.ts";

import { renderAt } from "./render.jsx";
import { field, startAccount, user } from "./seed.js";
import { server } from "./server.js";

const P1 = "11111111-1111-4111-8111-111111111111";
const SIGN_OUT_FAILED = "Couldn't sign out. Check your connection and try again.";

let stop;
afterEach(() => {
	stop?.();
	stop = undefined;
});

// The sync service as the app starts it (signed in), against a fake /api/sync
const withSync = () => {
	const fake = new FakeSyncServer();
	server.use(http.post("*/api/sync", fake.handle));
	stop = startSync({ isSignedIn: () => true, debounceMs: 60_000, intervalMs: 60_000 });
	return fake;
};

// The requests the page sends, by "METHOD /path"
const record = () => {
	const seen = [];
	server.events.on("request:start", ({ request }) =>
		seen.push(`${request.method} ${new URL(request.url).pathname}`)
	);
	return seen;
};

const signedInAccountPage = async () => {
	await startAccount();
	await renderAt(Account, { url: "/account", user });
	await screen.findByRole("heading", { name: "Welcome, Ann" });
};

const logOut = () => userEvent.click(screen.getByRole("button", { name: "Log out" }));

const userData = async () => {
	await saveProgram(P1, {
		name: "Mine",
		description: "",
		fields: [field("standard-arms", "arms")],
	});
};

describe("Log out", () => {
	it("sends what is unsent, signs out at '/api/auth/sign-out', then clears the local data (starter again, no mode)", async () => {
		await signedInAccountPage();
		await userData();
		const fake = withSync();
		const seen = record();
		server.use(http.post("*/api/auth/sign-out", () => HttpResponse.json({ success: true })));

		await logOut();

		await waitFor(async () => expect(await getMode()).toBeUndefined());
		expect(fake.pushes().length).toBeGreaterThan(0);
		expect(seen.filter((r) => r !== "POST /api/sync")).toContain("POST /api/auth/sign-out");
		expect((await db.programs.toArray()).map((p) => p.id)).toEqual(["standard"]);
		expect(await db.logEntries.count()).toBe(0);
		// Back on the choices
		expect(await screen.findByRole("button", { name: "Log in" })).toBeVisible();
	});

	it("asks before dropping changes that couldn't be sent, with their count; Cancel changes nothing", async () => {
		await signedInAccountPage();
		await userData();
		withSync();
		server.use(http.post("*/api/sync", () => HttpResponse.error())); // offline
		const seen = record();
		const confirm = vi.spyOn(globalThis, "confirm").mockReturnValue(false);

		await logOut();

		await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
		expect(confirm.mock.calls[0][0]).toMatch(/^\d+ changes haven't been sent and will be lost/);
		expect(seen).not.toContain("POST /api/auth/sign-out");
		expect(await db.programs.get(P1)).toBeDefined();
		expect(screen.getByRole("heading", { name: "Welcome, Ann" })).toBeVisible();
	});

	it("goes on when the user confirms losing the unsent changes", async () => {
		await signedInAccountPage();
		await userData();
		withSync();
		server.use(
			http.post("*/api/sync", () => HttpResponse.error()),
			http.post("*/api/auth/sign-out", () => HttpResponse.json({ success: true }))
		);
		vi.spyOn(globalThis, "confirm").mockReturnValue(true);

		await logOut();

		await waitFor(async () => expect(await db.programs.get(P1)).toBeUndefined());
	});

	// #36: the session cookie is httpOnly, so a failed sign-out must leave the user signed in with an error
	it("a network error on sign-out: stays signed in, keeps the data and shows the error (#36)", async () => {
		await signedInAccountPage();
		await userData();
		withSync();
		server.use(http.post("*/api/auth/sign-out", () => HttpResponse.error()));

		await logOut();

		expect(await screen.findByText(SIGN_OUT_FAILED)).toBeVisible();
		expect(screen.getByRole("heading", { name: "Welcome, Ann" })).toBeVisible();
		expect(await getMode()).toBe("account");
		expect(await db.programs.get(P1)).toBeDefined();
	});

	it("a 500 on sign-out: the same as offline, nothing is cleared (#36)", async () => {
		await signedInAccountPage();
		await userData();
		withSync();
		server.use(
			http.post("*/api/auth/sign-out", () =>
				HttpResponse.json(
					{ error: { code: "internal", message: "Something went wrong" } },
					{ status: 500 }
				)
			)
		);

		await logOut();

		expect(await screen.findByText(SIGN_OUT_FAILED)).toBeVisible();
		expect(await db.programs.get(P1)).toBeDefined();
	});

	it("a 401 on sign-out (the session already ended): the local data is cleared", async () => {
		await signedInAccountPage();
		await userData();
		withSync();
		server.use(
			http.post("*/api/auth/sign-out", () =>
				HttpResponse.json(
					{ error: { code: "unauthorized", message: "Not signed in" } },
					{ status: 401 }
				)
			)
		);

		await logOut();

		await waitFor(async () => expect(await db.programs.get(P1)).toBeUndefined());
		expect(screen.queryByText(SIGN_OUT_FAILED)).toBeNull();
	});
});

describe("Delete account", () => {
	const openDeleteForm = async () => {
		await userEvent.click(screen.getByRole("button", { name: "Delete account" }));
		await userEvent.type(screen.getByLabelText("Password"), "pw");
		await userEvent.click(screen.getByRole("button", { name: "CLOSE ACCOUNT" }));
	};
	const pathOf = (r) => new URL(r.url).pathname;

	it("posts only the password to an absolute '/api/auth/delete-user' (#44), then clears the local data without a sign-out", async () => {
		await signedInAccountPage();
		await userData();
		const seen = record();
		let body;
		server.use(
			http.post("*/api/auth/delete-user", async ({ request }) => {
				body = await request.json();
				expect(pathOf(request)).toBe("/api/auth/delete-user");
				return HttpResponse.json({ success: true });
			})
		);

		await openDeleteForm();

		await waitFor(async () => expect(await db.programs.get(P1)).toBeUndefined());
		expect(body).toEqual({ password: "pw" });
		expect(seen.filter((r) => r !== "GET /api/auth/get-session")).toEqual([
			"POST /api/auth/delete-user",
		]);
		expect(await getMode()).toBeUndefined();
		expect((await db.programs.toArray()).map((p) => p.id)).toEqual(["standard"]);
	});

	it("with a wrong password: shows the error as an alert and deletes nothing", async () => {
		await signedInAccountPage();
		await userData();
		const seen = record();
		server.use(
			http.post("*/api/auth/delete-user", () =>
				HttpResponse.json(
					{ code: "INVALID_PASSWORD", message: "Invalid password" },
					{ status: 400 }
				)
			)
		);

		await openDeleteForm();

		expect(await screen.findByText("Invalid password")).toBeVisible();
		expect(seen.filter((r) => r !== "GET /api/auth/get-session")).toEqual([
			"POST /api/auth/delete-user",
		]);
		expect(await db.programs.get(P1)).toBeDefined();
		expect(await getMode()).toBe("account");
	});
});

describe("Sign up", () => {
	it("pushes the device's own data, in account mode, and keeps the starter when the account is new", async () => {
		const fake = new FakeSyncServer();
		let signedIn = false; // the session starts with the sign-up
		server.use(
			http.post("*/api/sync", fake.handle),
			http.post("*/api/auth/sign-up/email", () => {
				signedIn = true;
				return HttpResponse.json({
					user: { id: "u1", name: "Ann", email: "a@example.com" },
					token: "t",
				});
			})
		);
		await renderAt(Account, { url: "/account" });
		stop = startSync({ isSignedIn: () => signedIn, debounceMs: 60_000, intervalMs: 60_000 });
		await saveProgram(P1, {
			name: "Mine",
			description: "",
			fields: [field("standard-arms", "arms")],
		});

		await userEvent.click(screen.getByRole("button", { name: "Create account" }));
		await userEvent.type(screen.getByLabelText("Name"), "Ann");
		await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
		await userEvent.type(screen.getByLabelText("Password"), "secret-pass-1");
		await userEvent.click(screen.getByRole("button", { name: "Register" }));

		await waitFor(() => expect(fake.records.has(`program:${P1}`)).toBe(true));
		expect(await getMode()).toBe("account");
	});
});
