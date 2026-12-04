// The Programs page (routes "/programs" -> redirect, "/programs/private", "/programs/public"; main container:
// containers/programs).
import { getProgram, listSavedPrograms } from "@/data/programs.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { getPath, renderApp } from "./render.jsx";
import { field, startLocal, withProgram } from "./seed.js";
import { server } from "./server.js";

// What the API returns for a library program
const libraryProgram = (id, name, author) => ({
	id,
	name,
	author,
	description: `${name} description`,
	publishedAt: "2024-05-01T00:00:00.000Z",
	fields: [field("7d2e3f4a-5b6c-4d7e-8f80-91a2b3c4d5e6", "arms")],
});
const LIB_ID = "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4";

describe("Programs page, private list", () => {
	it("lists the saved programs with their actions; the only (standard) program can't be deleted", async () => {
		await startLocal();
		await renderApp("/programs/private");

		expect(screen.getByRole("heading", { name: "Programs Page" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Private" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Public" })).toBeEnabled();
		expect(await screen.findByText("Standard program")).toBeVisible();
		expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Duplicate" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Edit" })).toBeEnabled();
		await waitFor(() => expect(screen.getByRole("button", { name: "Activate" })).toBeDisabled());
	});

	it("redirects /programs to the private list", async () => {
		await startLocal();
		await renderApp("/programs");
		expect(screen.getByRole("button", { name: "Private" })).toBeDisabled();
		expect(getPath()).toBe("/programs/private");
	});

	it("opens the program's editor at /programs/<id>/edit when Edit is clicked", async () => {
		await startLocal();
		await renderApp("/programs/private");
		await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
		expect(getPath()).toBe("/programs/standard/edit");
		expect(await screen.findByRole("heading", { name: "Edit Program" })).toBeVisible();
	});

	it("shows the not-found view for a list that doesn't exist", async () => {
		await startLocal();
		await renderApp("/programs/shared");
		expect(screen.getByRole("heading", { name: "Page not found" })).toBeVisible();
		expect(screen.queryByRole("heading", { name: "Programs Page" })).toBeNull();
	});

	it("duplicates a program (new id, ' (copy)' name) and activates another", async () => {
		await startLocal();
		await renderApp("/programs/private");
		await userEvent.click(await screen.findByRole("button", { name: "Duplicate" }));

		const copy = await screen.findByText("Standard program (copy)");
		await userEvent.click(
			within(copy.closest(".snippet")).getByRole("button", { name: "Activate" })
		);
		await waitFor(async () =>
			expect((await listSavedPrograms())[0].name).toBe("Standard program (copy)")
		);
		expect((await listSavedPrograms()).map((p) => p.name)).toEqual([
			"Standard program (copy)",
			"Standard program",
		]);
	});

	it("deletes a program that isn't the last one", async () => {
		await startLocal();
		await withProgram("p1", { name: "Mine", fields: [] });
		await renderApp("/programs/private");
		const row = (await screen.findByText("Mine")).closest(".snippet");
		await userEvent.click(within(row).getByRole("button", { name: "Delete" }));
		await waitFor(() => expect(screen.queryByText("Mine")).toBeNull());
		expect(await getProgram("p1")).toBeUndefined();
	});
});

describe("Programs page, public list", () => {
	it("downloads the public programs and lists them with their authors", async () => {
		let requests = 0;
		server.use(
			http.get("*/api/library", () => {
				requests++;
				return HttpResponse.json([libraryProgram(LIB_ID, "Strength 5x5", "Bob")]);
			})
		);
		await startLocal();
		await renderApp("/programs/public");

		expect(await screen.findByText("Strength 5x5")).toBeVisible();
		expect(screen.getByText("Bob")).toBeVisible();
		expect(screen.getByRole("button", { name: "View" })).toBeEnabled();
		expect(await screen.findByRole("button", { name: "More" })).toBeVisible();
		expect(requests).toBe(1);
	});

	// Before M4 step 7 an empty library answered 404 "No programs found" and the page showed it as an error.
	it("shows an empty list without an error when there are no public programs", async () => {
		let requests = 0;
		server.use(
			http.get("*/api/library", () => {
				requests++;
				return HttpResponse.json([]);
			})
		);
		await startLocal();
		await renderApp("/programs/public");

		await waitFor(() => expect(requests).toBe(1));
		expect(await screen.findByRole("button", { name: "More" })).toBeVisible();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(globalThis.document.querySelector(".alert")).toBeNull();
		// One fetch per mount: an empty answer used to refetch in a loop.
		expect(requests).toBe(1);
	});

	it("shows the server's error as an alert when the library can't be loaded", async () => {
		server.use(
			http.get("*/api/library", () =>
				HttpResponse.json(
					{ error: { code: "internal", message: "Library is down" } },
					{ status: 500 }
				)
			)
		);
		await startLocal();
		await renderApp("/programs/public");
		expect(await screen.findByText("Library is down")).toBeVisible();
	});

	it("opens the program preview in the modal when View is clicked, and Save keeps the program under its library id", async () => {
		server.use(
			http.get("*/api/library", () =>
				HttpResponse.json([libraryProgram(LIB_ID, "Strength 5x5", "Bob")])
			)
		);
		await startLocal();
		await renderApp("/programs/public");

		await userEvent.click(await screen.findByRole("button", { name: "View" }));
		const modal = globalThis.document.querySelector(".modal");
		expect(within(modal).getByRole("heading", { name: "Strength 5x5" })).toBeVisible();

		await userEvent.click(within(modal).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(globalThis.document.querySelector(".modal")).toBeNull());
		expect((await getProgram(LIB_ID))?.name).toBe("Strength 5x5");
		// The list marks it as saved (greyed out)
		await waitFor(() =>
			expect(screen.getByText("Strength 5x5").closest(".snippet")).toHaveClass("snippet--greyedOut")
		);
	});
});
