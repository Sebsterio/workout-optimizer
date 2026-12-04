// The program preview (shown in the modal over the Programs page; container: containers/program-preview).
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { ProgramPreview } from "@/containers/program-preview";

import { makeStore, renderAt } from "./render.jsx";
import { offline, withStandardProgram } from "./seed.js";

const program = {
	id: "pub1",
	name: "Strength 5x5",
	author: "Bob",
	description: "Five sets of five",
	dateModified: "2024-05-01T00:00:00.000Z",
	isPublic: true,
	fields: [
		{
			name: "squat",
			levels: [{ id: "l1", label: "Heavy", intensity: 3, rest: 2 }],
			details: [{ id: "d1", label: "kg", type: "number", defaultVal: 60 }],
		},
	],
};

const renderPreview = (store) =>
	renderAt((props) => <ProgramPreview program={program} {...props} />, {
		url: "/programs/public",
		store,
	});

describe("Program preview", () => {
	it("shows the program and offers to save and activate it", () => {
		const store = makeStore();
		withStandardProgram(store);
		renderPreview(store);

		expect(screen.getByRole("heading", { name: "Strength 5x5" })).toBeVisible();
		expect(screen.getByText("Five sets of five")).toBeVisible();
		expect(screen.getByRole("heading", { name: "squat" })).toBeVisible();
		expect(screen.getByText("Heavy")).toBeVisible();
		expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Activate" })).toBeEnabled();
	});

	it("saves the program into the saved list and closes the modal", async () => {
		const store = makeStore();
		withStandardProgram(store);
		offline(store);
		renderPreview(store);

		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		expect(store.getState().programs.saved.map((p) => p.id)).toContain("pub1");
		expect(store.getState().modal.isOpen).toBe(false);
	});

	it("exposes the scrollable details as a focusable, named region (#115)", () => {
		const store = makeStore();
		withStandardProgram(store);
		renderPreview(store);

		const region = screen.getByRole("region", { name: "Program details" });
		expect(region).toHaveAttribute("tabindex", "0");
		region.focus();
		expect(region).toHaveFocus();
	});
});
