// The program editor (route "/programs/:programId/edit", main container: containers/program-menu).
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";

import { addLocalSavedProgram } from "@/state/programs/programs.actions";

import { getPath, makeStore, renderApp } from "./render.jsx";
import { offline, signedIn } from "./seed.js";
import { server } from "./server.js";

const privateProgram = {
	id: "p1",
	name: "My program",
	description: "Pull and push",
	isPublic: false,
	isPublished: false,
	isPublishing: false,
	fields: [{ name: "arms" }, { name: "back" }],
};

const editUrl = (id = "p1") => `/programs/${id}/edit`;
const renderEditor = (store = storeEditing(), id = "p1") =>
	renderApp(editUrl(id), { store, start: false });

const storeEditing = (program = privateProgram) => {
	const store = makeStore();
	signedIn(store);
	store.dispatch(addLocalSavedProgram(program));
	return store;
};

describe("Program editor", () => {
	it("shows the program's name, description and fields", () => {
		renderEditor();
		expect(screen.getByRole("heading", { name: "Edit Program" })).toBeVisible();
		expect(screen.getByLabelText("Program Name:")).toHaveValue("My program");
		expect(screen.getByLabelText("Description:")).toHaveValue("Pull and push");
		expect(screen.getByText("arms")).toBeVisible();
		expect(screen.getByText("back")).toBeVisible();
	});

	it("keeps Save and Cancel disabled until something is edited, and Cancel restores the values", async () => {
		renderEditor();
		const save = screen.getByRole("button", { name: "Save" });
		const cancel = screen.getByRole("button", { name: "Cancel" });
		expect(save).toBeDisabled();
		expect(cancel).toBeDisabled();

		await userEvent.type(screen.getByLabelText("Program Name:"), " v2");
		expect(save).toBeEnabled();

		await userEvent.click(cancel);
		expect(screen.getByLabelText("Program Name:")).toHaveValue("My program");
		expect(save).toBeDisabled();
	});

	it("disables Publish for a public program", () => {
		renderEditor(storeEditing({ ...privateProgram, id: "pub", isPublic: true }), "pub");
		expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
	});

	it("saves the edit locally and posts the program to the API", async () => {
		// updateRemoteProgram logs the response; keep the output clean
		vi.spyOn(console, "log").mockImplementation(() => {});
		let received;
		let tokenHeader;
		server.use(
			http.post("*/api/program/update", async ({ request }) => {
				received = await request.json();
				tokenHeader = request.headers.get("x-auth-token");
				return HttpResponse.json({}, { status: 200 });
			})
		);
		const store = storeEditing();
		renderEditor(store);

		await userEvent.type(screen.getByLabelText("Program Name:"), " v2");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => expect(received).toBeDefined());
		expect(received).toMatchObject({ id: "p1", name: "My program" });
		expect(tokenHeader).toBeNull();
		const saved = store.getState().programs.saved.find((p) => p.id === "p1");
		expect(saved.name).toBe("My program v2");
	});
});

describe("Program editor, public program", () => {
	const publicProgram = { ...privateProgram, id: "pub", name: "Strength", isPublic: true };

	// Editing a public program saves a customized copy under a new id; the URL follows it
	const openPublic = () => {
		const store = makeStore();
		offline(store);
		store.dispatch(addLocalSavedProgram(publicProgram));
		renderApp("/programs/pub/edit", { store, start: false });
		// The not-found view must never flash while the id changes
		let sawNotFound = false;
		// Check every added node, not the live page, so a view that appears and goes within one task still counts.
		const observer = new globalThis.MutationObserver((records) => {
			for (const record of records) {
				for (const node of record.addedNodes) {
					if (node.textContent?.includes("Page not found")) sawNotFound = true;
				}
			}
		});
		observer.observe(globalThis.document.body, {
			childList: true,
			subtree: true,
			characterData: true,
		});
		return { store, seen: () => sawNotFound, stop: () => observer.disconnect() };
	};

	it("follows the customized copy's new id when the program is saved", async () => {
		const { seen, stop } = openPublic();
		await userEvent.type(screen.getByLabelText("Description:"), " edited");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		const match = getPath().match(/^\/programs\/([^/]+)\/edit$/);
		expect(match).not.toBeNull();
		expect(match[1]).not.toBe("pub");
		expect(screen.getByLabelText("Program Name:")).toHaveValue("Strength (custom)");
		expect(screen.getByLabelText("Description:")).toHaveValue("Pull and push edited");
		stop();
		expect(seen()).toBe(false);
	});

	it("follows the new id after a field-level edit, and keeps unsaved input", async () => {
		const { seen, stop } = openPublic();
		await userEvent.type(screen.getByLabelText("Program Name:"), " draft");
		const field = screen.getByText("arms").closest(".snippet");
		await userEvent.click(within(field).getByRole("button", { name: "Duplicate" }));

		expect(getPath()).not.toBe("/programs/pub/edit");
		expect(getPath()).toMatch(/^\/programs\/[^/]+\/edit$/);
		expect(screen.getAllByText(/^arms/).length).toBeGreaterThan(1);
		expect(screen.getByLabelText("Program Name:")).toHaveValue("Strength draft");
		stop();
		expect(seen()).toBe(false);
	});
});
