// The Tracker page (route "/", the app's home once signed in or offline; main container: containers/tracker).
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import Tracker from "@/containers/tracker";

import { makeStore, renderAt } from "./render.jsx";
import { offline, withStandardProgram } from "./seed.js";

describe("Tracker page", () => {
	it("lists the current program's fields in the side column", () => {
		const store = makeStore();
		withStandardProgram(store);
		offline(store);
		renderAt(Tracker, { url: "/", store });

		for (const name of ["cardio", "arms", "chest", "back"]) {
			expect(screen.getByText(name)).toBeVisible();
		}
	});

	it("renders today's column (jsdom has no layout, so three day columns)", () => {
		const store = makeStore();
		withStandardProgram(store);
		offline(store);
		const { container } = renderAt(Tracker, { url: "/", store });

		expect(container.querySelectorAll(".tracker-column--today")).toHaveLength(1);
		expect(container.querySelectorAll(".entry--activity")).toHaveLength(0);
	});

	it("opens the field editor in the modal when a field is clicked", async () => {
		const store = makeStore();
		withStandardProgram(store);
		offline(store);
		renderAt(Tracker, { url: "/", store });

		await userEvent.click(screen.getByText("arms"));
		expect(store.getState().modal).toMatchObject({ isOpen: true, mode: "program-field" });
		expect(store.getState().modal.data.field.name).toBe("arms");
	});
});

describe("Tracker table keyboard access (#115)", () => {
	it("exposes the scrollable table as a focusable, named region", () => {
		const store = makeStore();
		withStandardProgram(store);
		offline(store);
		renderAt(Tracker, { url: "/", store });

		const region = screen.getByRole("region", { name: "Tracker table" });
		expect(region).toHaveAttribute("tabindex", "0");
		region.focus();
		expect(region).toHaveFocus();
	});
});
