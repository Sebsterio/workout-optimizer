// The "Edit Field" modal (opened from the tracker or the program editor; container: containers/program-field-menu).
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import ProgramFieldMenu from "@/containers/program-field-menu";
import { addLocalSavedProgram } from "@/state/programs/programs.actions";

import { makeStore, renderAt } from "./render.jsx";
import { offline } from "./seed.js";

const field = { name: "arms", description: "Curls and dips", levels: [], details: [] };
const program = {
	id: "p1",
	name: "My program",
	description: "",
	isPublic: false,
	isPublished: false,
	isPublishing: false,
	fields: [field, { name: "back", levels: [], details: [] }],
};

const renderMenu = () => {
	const store = makeStore();
	offline(store);
	store.dispatch(addLocalSavedProgram(program));
	const closeModal = () => {};
	renderAt(() => <ProgramFieldMenu data={{ program, field }} closeModal={closeModal} />, {
		url: "/programs/p1/edit",
		store,
	});
	return store;
};

describe("Edit Field modal", () => {
	it("shows the tabs and the field's labelled name and description", () => {
		renderMenu();
		expect(screen.getByRole("heading", { name: "Edit Field" })).toBeVisible();
		for (const tab of ["Description", "Icon", "Parameters", "Levels"]) {
			expect(screen.getByRole("button", { name: tab })).toBeVisible();
		}
		expect(screen.getByLabelText("name")).toHaveValue("arms");
		expect(screen.getByLabelText("description")).toHaveValue("Curls and dips");
	});

	it("saves a renamed field into the program", async () => {
		const store = renderMenu();
		const name = screen.getByLabelText("name");
		await userEvent.clear(name);
		await userEvent.type(name, "biceps");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		const saved = store.getState().programs.saved.find((p) => p.id === "p1");
		expect(saved.fields.map((f) => f.name)).toEqual(["biceps", "back"]);
	});
});
