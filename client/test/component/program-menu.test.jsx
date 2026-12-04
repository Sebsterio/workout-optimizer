// The program editor (route "/edit-program", main container: containers/program-menu).
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";

import { ProgramMenu } from "@/containers/program-menu";
import { addLocalSavedProgram } from "@/state/programs/programs.actions";

import { makeStore, renderAt } from "./render.jsx";
import { setEditedProgram, signedIn } from "./seed.js";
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

const storeEditing = (program = privateProgram) => {
	const store = makeStore();
	signedIn(store);
	store.dispatch(addLocalSavedProgram(program));
	store.dispatch(setEditedProgram(program.id));
	return store;
};

describe("Program editor", () => {
	it("shows the program's name, description and fields", () => {
		renderAt(ProgramMenu, { url: "/edit-program", store: storeEditing() });
		expect(screen.getByRole("heading", { name: "Edit Program" })).toBeVisible();
		expect(screen.getByLabelText("Program Name:")).toHaveValue("My program");
		expect(screen.getByLabelText("Description:")).toHaveValue("Pull and push");
		expect(screen.getByText("arms")).toBeVisible();
		expect(screen.getByText("back")).toBeVisible();
	});

	it("keeps Save and Cancel disabled until something is edited, and Cancel restores the values", async () => {
		renderAt(ProgramMenu, { url: "/edit-program", store: storeEditing() });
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
		renderAt(ProgramMenu, {
			url: "/edit-program",
			store: storeEditing({ ...privateProgram, id: "pub", isPublic: true }),
		});
		expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
	});

	it("saves the edit locally and posts the program to the API", async () => {
		// updateRemoteProgram logs the response; keep the output clean
		vi.spyOn(console, "log").mockImplementation(() => {});
		let received;
		let token;
		server.use(
			http.post("*/api/program/update", async ({ request }) => {
				received = await request.json();
				token = request.headers.get("x-auth-token");
				return HttpResponse.json({}, { status: 200 });
			})
		);
		const store = storeEditing();
		renderAt(ProgramMenu, { url: "/edit-program", store });

		await userEvent.type(screen.getByLabelText("Program Name:"), " v2");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(() => expect(received).toBeDefined());
		expect(received).toMatchObject({ id: "p1", name: "My program" });
		expect(token).toBe("tok");
		const saved = store.getState().programs.saved.find((p) => p.id === "p1");
		expect(saved.name).toBe("My program v2");
		vi.restoreAllMocks();
	});
});
