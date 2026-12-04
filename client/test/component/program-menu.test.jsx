// The program editor (route "/programs/:programId/edit", main container: containers/program-menu).
import { getProgram } from "@/data/programs.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import { renderApp } from "./render.jsx";
import { field, startAccount, startLocal, user, withProgram } from "./seed.js";
import { server } from "./server.js";

const arms = field("standard-arms", "arms");
const back = field("standard-back", "back");
const program = { name: "My program", description: "Pull and push", fields: [arms, back] };

const renderEditor = async ({ signedIn = true } = {}) => {
	if (signedIn) await startAccount();
	else await startLocal();
	await withProgram("p1", program);
	await renderApp("/programs/p1/edit", { user: signedIn ? user : null });
	await screen.findByRole("heading", { name: "Edit Program" });
};

describe("Program editor", () => {
	it("shows the program's name, description and fields", async () => {
		await renderEditor();
		expect(screen.getByLabelText("Program Name:")).toHaveValue("My program");
		expect(screen.getByLabelText("Description:")).toHaveValue("Pull and push");
		expect(screen.getByText("arms")).toBeVisible();
		expect(screen.getByText("back")).toBeVisible();
	});

	it("keeps Save and Cancel disabled until something is edited, and Cancel restores the values", async () => {
		await renderEditor();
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

	it("saves the edit in the local database (and nowhere else: the sync service sends it)", async () => {
		await renderEditor();
		await userEvent.type(screen.getByLabelText("Program Name:"), " v2");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () => expect((await getProgram("p1")).name).toBe("My program v2"));
		expect((await getProgram("p1")).fields.map((f) => f.id)).toEqual([
			"standard-arms",
			"standard-back",
		]);
	});

	it("refuses an empty program name with an alert, saving nothing", async () => {
		await renderEditor();
		await userEvent.clear(screen.getByLabelText("Program Name:"));
		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByText(/program name must be 1 to 100 characters/)).toBeVisible();
		expect((await getProgram("p1")).name).toBe("My program");
	});

	it("duplicates a field (a new field with its own id, before the original) and deletes one", async () => {
		await renderEditor();
		const arm = screen.getByText("arms").closest(".snippet");
		await userEvent.click(within(arm).getByRole("button", { name: "Duplicate" }));

		await waitFor(async () => expect((await getProgram("p1")).fields).toHaveLength(3));
		const [copy, original] = (await getProgram("p1")).fields;
		expect(copy.name).toBe("arms (copy)");
		expect(copy.id).not.toBe(original.id);
		expect(original.id).toBe("standard-arms");

		const row = (await screen.findByText("arms (copy)")).closest(".snippet");
		await userEvent.click(within(row).getByRole("button", { name: "Delete" }));
		await waitFor(async () => expect((await getProgram("p1")).fields).toHaveLength(2));
	});

	it("moves a field down", async () => {
		await renderEditor();
		const arm = screen.getByText("arms").closest(".snippet");
		await userEvent.click(within(arm).getByRole("button", { name: "Down" }));
		await waitFor(async () =>
			expect((await getProgram("p1")).fields.map((f) => f.name)).toEqual(["back", "arms"])
		);
	});

	it("keeps unsaved input in the name field when a field is edited", async () => {
		await renderEditor();
		await userEvent.type(screen.getByLabelText("Program Name:"), " draft");
		const arm = screen.getByText("arms").closest(".snippet");
		await userEvent.click(within(arm).getByRole("button", { name: "Duplicate" }));
		await screen.findByText("arms (copy)");
		expect(screen.getByLabelText("Program Name:")).toHaveValue("My program draft");
	});
});

describe("Program editor, publishing (#121)", () => {
	it("hides Publish when nobody is signed in", async () => {
		await renderEditor({ signedIn: false });
		expect(screen.queryByRole("button", { name: /^Publish/ })).toBeNull();
	});

	it("publishes the program's data to the library when signed in, and shows it as published", async () => {
		let received;
		server.use(
			http.post("*/api/library", async ({ request }) => {
				received = await request.json();
				return HttpResponse.json({ id: "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4" }, { status: 201 });
			})
		);
		await renderEditor();
		await userEvent.click(screen.getByRole("button", { name: "Publish" }));

		const published = await screen.findByRole("button", { name: "Published" });
		expect(published).toBeDisabled();
		expect(received).toMatchObject({ name: "My program", description: "Pull and push" });
		expect(received.id).toBeUndefined();
		expect(received.fields.map((f) => f.id)).toEqual(["standard-arms", "standard-back"]);
	});

	it("shows the server's message as an alert when publishing fails, and offers Publish again", async () => {
		server.use(
			http.post("*/api/library", () =>
				HttpResponse.json(
					{ error: { code: "bad_request", message: "Too many programs" } },
					{ status: 400 }
				)
			)
		);
		await renderEditor();
		await userEvent.click(screen.getByRole("button", { name: "Publish" }));
		expect(await screen.findByText("Too many programs")).toBeVisible();
		expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
	});
});

describe("Program editor, a program saved from the library", () => {
	// Before step 10 editing a public program saved a customized copy under a new id and the URL followed it. A saved
	// library program is now the user's own: edited in place.
	it("is edited in place: the id, the URL and the name stay", async () => {
		await startLocal();
		await withProgram("5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4", { ...program, name: "Strength" });
		await renderApp("/programs/5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4/edit");
		await userEvent.type(await screen.findByLabelText("Description:"), " edited");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () =>
			expect((await getProgram("5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4")).description).toBe(
				"Pull and push edited"
			)
		);
		expect(screen.getByLabelText("Program Name:")).toHaveValue("Strength");
	});
});
