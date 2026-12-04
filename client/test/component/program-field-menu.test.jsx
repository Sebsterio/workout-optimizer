// The "Edit Field" modal (opened from the tracker or the program editor; container: containers/program-field-menu).
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import ProgramFieldMenu from "@/containers/program-field-menu";

import { renderAt } from "./render.jsx";
import { field, savedProgram, startLocal, withProgram } from "./seed.js";

const arms = field("standard-arms", "arms", { description: "Curls and dips" });
const back = field("standard-back", "back");

const renderMenu = async () => {
	await startLocal();
	await withProgram("p1", { name: "My program", fields: [arms, back] });
	const closeModal = () => {};
	await renderAt(
		() => <ProgramFieldMenu data={{ programId: "p1", field: arms }} closeModal={closeModal} />,
		{
			url: "/programs/p1/edit",
		}
	);
	await screen.findByRole("heading", { name: "Edit Field" });
};

describe("Edit Field modal", () => {
	it("shows the tabs and the field's labelled name and description", async () => {
		await renderMenu();
		for (const tab of ["Description", "Icon", "Parameters", "Levels"]) {
			expect(screen.getByRole("button", { name: tab })).toBeVisible();
		}
		expect(screen.getByLabelText("name")).toHaveValue("arms");
		expect(screen.getByLabelText("description")).toHaveValue("Curls and dips");
	});

	it("saves a renamed field into the program, keeping the field's id", async () => {
		await renderMenu();
		const name = screen.getByLabelText("name");
		await userEvent.clear(name);
		await userEvent.type(name, "biceps");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () =>
			expect((await savedProgram("p1")).data.fields.map((f) => [f.id, f.name])).toEqual([
				["standard-arms", "biceps"],
				["standard-back", "back"],
			])
		);
	});

	it("lets a field keep its own name while editing it (names are unique among the other fields)", async () => {
		await renderMenu();
		const name = screen.getByLabelText("name");
		await userEvent.clear(name);
		await userEvent.type(name, "arms");
		expect(name).toHaveValue("arms");
	});

	it("adds a parameter with a stable id before the 'done' box and keeps it when saved", async () => {
		await renderMenu();
		await userEvent.click(screen.getByRole("button", { name: "Parameters" }));
		await userEvent.click(screen.getByRole("button", { name: "New parameter" }));
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () => {
			const saved = (await savedProgram("p1")).data.fields[0];
			expect(saved.params.map((p) => p.label)).toEqual(["sets", "new", "done"]);
			expect(saved.params[1].id).toMatch(/^[A-Za-z0-9_-]{1,36}$/);
		});
	});
});
