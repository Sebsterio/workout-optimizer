// The Programs page (routes "/programs" -> redirect, "/programs/private", "/programs/public"; main container:
// containers/programs).
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { getPath, makeStore, renderApp } from "./render.jsx";
import { withStandardProgram } from "./seed.js";
import { server } from "./server.js";

// What the API returns for a public program: fields are a JSON string
const remoteProgram = (id, name, author) => ({
	id,
	name,
	author,
	description: `${name} description`,
	dateModified: "2024-05-01T00:00:00.000Z",
	fields: JSON.stringify([{ name: "arms" }]),
});

describe("Programs page, private list", () => {
	it("lists the saved programs with their actions; the only (standard) program can't be deleted", () => {
		const store = makeStore();
		withStandardProgram(store);
		renderApp("/programs/private", { store });

		expect(screen.getByRole("heading", { name: "Programs Page" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Private" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Public" })).toBeEnabled();
		expect(screen.getByText("Standard program")).toBeVisible();
		expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Duplicate" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Edit" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Activate" })).toBeDisabled();
	});

	it("redirects /programs to the private list", () => {
		const store = makeStore();
		withStandardProgram(store);
		renderApp("/programs", { store });
		expect(screen.getByRole("button", { name: "Private" })).toBeDisabled();
		expect(getPath()).toBe("/programs/private");
	});

	it("opens the program's editor at /programs/<id>/edit when Edit is clicked", async () => {
		const store = makeStore();
		withStandardProgram(store);
		renderApp("/programs/private", { store });
		await userEvent.click(screen.getByRole("button", { name: "Edit" }));
		expect(getPath()).toBe("/programs/standard/edit");
		expect(screen.getByRole("heading", { name: "Edit Program" })).toBeVisible();
	});

	it("shows the not-found view for a list that doesn't exist", () => {
		const store = makeStore();
		withStandardProgram(store);
		renderApp("/programs/shared", { store });
		expect(screen.getByRole("heading", { name: "Page not found" })).toBeVisible();
		expect(screen.queryByRole("heading", { name: "Programs Page" })).toBeNull();
	});
});

describe("Programs page, public list", () => {
	it("downloads the public programs and lists them with their authors", async () => {
		let requests = 0;
		server.use(
			http.get("*/api/programs/public", () => {
				requests++;
				return HttpResponse.json([remoteProgram("a1", "Strength 5x5", "Bob")]);
			})
		);
		const store = makeStore();
		withStandardProgram(store);
		renderApp("/programs/public", { store });

		expect(await screen.findByText("Strength 5x5")).toBeVisible();
		expect(screen.getByText("Bob")).toBeVisible();
		expect(screen.getByRole("button", { name: "View" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "More" })).toBeVisible();
		expect(requests).toBe(1);
	});

	// Before M4 step 7 an empty library answered 404 "No programs found" and the page showed it as an error.
	it("shows an empty list without an error when there are no public programs", async () => {
		let requests = 0;
		server.use(
			http.get("*/api/programs/public", () => {
				requests++;
				return HttpResponse.json([]);
			})
		);
		const store = makeStore();
		withStandardProgram(store);
		renderApp("/programs/public", { store });

		await waitFor(() => expect(requests).toBe(1));
		expect(screen.getByRole("button", { name: "More" })).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(store.getState().error.msg).toBe("");
		// One fetch per mount: an empty answer used to refetch in a loop.
		expect(requests).toBe(1);
	});

	it("opens the program preview in the modal when View is clicked", async () => {
		server.use(
			http.get("*/api/programs/public", () =>
				HttpResponse.json([remoteProgram("a1", "Strength 5x5", "Bob")])
			)
		);
		const store = makeStore();
		withStandardProgram(store);
		renderApp("/programs/public", { store });

		await userEvent.click(await screen.findByRole("button", { name: "View" }));
		expect(store.getState().modal).toMatchObject({ isOpen: true, mode: "program" });
		expect(store.getState().modal.data.name).toBe("Strength 5x5");
	});
});
