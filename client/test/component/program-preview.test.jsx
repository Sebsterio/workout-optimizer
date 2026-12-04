// The program preview (shown in the modal over the Programs page; container: containers/program-preview).
import { getProgram } from "@/data/programs.ts";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { ProgramPreview } from "@/containers/program-preview";

import { renderAt } from "./render.jsx";
import { startLocal } from "./seed.js";

const LIBRARY_ID = "5b0c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4";
const program = {
	id: LIBRARY_ID,
	name: "Strength 5x5",
	author: "Bob",
	description: "Five sets of five",
	publishedAt: "2024-05-01T00:00:00.000Z",
	fields: [
		{
			id: "6c1d2e3f-4a5b-4c6d-8e7f-8091a2b3c4d5",
			name: "squat",
			icon: "quads",
			levels: [{ id: "l1", label: "Heavy", intensity: 3, rest: 2 }],
			params: [{ id: "d1", label: "kg", type: "number", default: 60 }],
		},
	],
};

const renderPreview = async () => {
	await startLocal();
	await renderAt((props) => <ProgramPreview program={program} {...props} />, {
		url: "/programs/public",
	});
};

describe("Program preview", () => {
	it("shows the program with its author and publication date, and offers to save and activate it", async () => {
		await renderPreview();

		expect(screen.getByRole("heading", { name: "Strength 5x5" })).toBeVisible();
		expect(screen.getByText("Five sets of five")).toBeVisible();
		expect(screen.getByText(/Bob/)).toBeVisible();
		expect(screen.getByText(/Wed May 01 2024/)).toBeVisible();
		expect(screen.getByRole("heading", { name: "squat" })).toBeVisible();
		expect(screen.getByText("Heavy")).toBeVisible();
		expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Activate" })).toBeEnabled();
	});

	it("saves the program under the library copy's id, and shows it as saved", async () => {
		await renderPreview();

		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(async () => expect((await getProgram(LIBRARY_ID))?.name).toBe("Strength 5x5"));
		expect((await getProgram(LIBRARY_ID)).fields.map((f) => f.id)).toEqual([program.fields[0].id]);
	});

	it("shows 'Saved' (disabled) for a program that is already saved", async () => {
		await renderPreview();
		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(await screen.findByRole("button", { name: "Saved" })).toBeDisabled();
	});

	it("exposes the scrollable details as a focusable, named region (#115)", async () => {
		await renderPreview();

		const region = screen.getByRole("region", { name: "Program details" });
		expect(region).toHaveAttribute("tabindex", "0");
		region.focus();
		expect(region).toHaveFocus();
	});
});
