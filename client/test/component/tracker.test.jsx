// The Tracker page (route "/", the app's home once signed in or as a guest; main container: containers/tracker).
import { db } from "@/data/db.ts";
import { getEntry } from "@/data/entries.ts";
import { saveEntry } from "@/data/entries.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import Tracker from "@/containers/tracker";
import { toLocalDate } from "@/utils/date";

import { renderAt } from "./render.jsx";
import { startLocal } from "./seed.js";

const today = () => toLocalDate(new Date());
const dayOffset = (offset) => {
	const date = new Date();
	date.setDate(date.getDate() + offset);
	return toLocalDate(date);
};

describe("Tracker page", () => {
	it("lists the current protocol's targets in the side column", async () => {
		await startLocal();
		await renderAt(Tracker, { url: "/" });

		for (const name of ["cardio", "arms", "chest", "back"]) {
			expect(await screen.findByText(name)).toBeVisible();
		}
	});

	it("renders exactly one column for today and no logged entries", async () => {
		await startLocal();
		const { container } = await renderAt(Tracker, { url: "/" });
		await screen.findByText("arms");

		expect(container.querySelectorAll(".tracker-column--today")).toHaveLength(1);
		expect(container.querySelectorAll(".entry--activity")).toHaveLength(0);
	});

	it("opens the target editor in the modal when a target is clicked", async () => {
		await startLocal();
		await renderAt(Tracker, { url: "/" });

		await userEvent.click(await screen.findByText("arms"));
		expect(await screen.findByRole("heading", { name: "Edit Target" })).toBeVisible();
		expect(screen.getByLabelText("name")).toHaveValue("arms");
	});

	it("shows a logged entry in its day's cell and its values as a string", async () => {
		await startLocal();
		await saveEntry(today(), "standard-arms", {
			date: today(),
			targetId: "standard-arms",
			intensity: 2,
			recovery: 1,
			params: { "arms-sets": 3, "arms-reps": 10, "arms-kg": 20, "arms-done": true },
		});
		const { container } = await renderAt(Tracker, { url: "/" });

		await waitFor(() => expect(container.querySelectorAll(".entry--activity")).toHaveLength(1));
		expect(container.querySelector(".entry__details--done")).toHaveTextContent("3-10-20");
	});

	it("shows the recovery an entry leaves on the following days", async () => {
		await startLocal();
		await saveEntry(dayOffset(-1), "standard-arms", {
			date: dayOffset(-1),
			targetId: "standard-arms",
			intensity: 3,
			recovery: 2,
			params: {},
		});
		const { container } = await renderAt(Tracker, { url: "/" });

		// Yesterday's entry with 2 days of recovery: the recovery shows today and tomorrow
		await waitFor(() => expect(container.querySelectorAll(".entry--recovery")).toHaveLength(2));
	});

	it("logs an exercise through the entry menu with one value per metric, and the target's defaults", async () => {
		await startLocal();
		const { container } = await renderAt(Tracker, { url: "/" });
		await screen.findByText("arms");

		const armsRow = 1; // cardio, arms, ...
		const cell = container
			.querySelectorAll(".tracker-column--today .tracker-column__cell")
			[armsRow].querySelector(".entry");
		await userEvent.click(cell);

		expect(await screen.findByRole("heading", { name: "New Exercise" })).toBeVisible();
		const modal = within(globalThis.document.querySelector(".modal"));
		expect(modal.getByLabelText("sets")).toHaveValue(1);
		expect(modal.getByLabelText("reps")).toHaveValue(10);
		expect(modal.getByLabelText("kg")).toHaveValue(20);
		expect(modal.getByLabelText("done")).toBeChecked();

		await userEvent.clear(modal.getByLabelText("kg"));
		await userEvent.type(modal.getByLabelText("kg"), "25");
		await userEvent.click(modal.getByRole("button", { name: /^Medium Recovery:/ }));

		await waitFor(async () =>
			expect(await getEntry(today(), "standard-arms")).toEqual({
				date: today(),
				targetId: "standard-arms",
				intensity: 2,
				recovery: 1,
				params: { "arms-sets": 1, "arms-reps": 10, "arms-kg": 25, "arms-done": true },
			})
		);
		await waitFor(() => expect(container.querySelectorAll(".entry--activity")).toHaveLength(1));
	});

	it("deletes an entry from its menu", async () => {
		await startLocal();
		await saveEntry(today(), "standard-arms", {
			date: today(),
			targetId: "standard-arms",
			intensity: 1,
			recovery: 0,
			params: {},
		});
		const { container } = await renderAt(Tracker, { url: "/" });
		await waitFor(() => expect(container.querySelectorAll(".entry--activity")).toHaveLength(1));

		await userEvent.click(container.querySelector(".entry--activity"));
		await userEvent.click(await screen.findByRole("button", { name: "Delete" }));
		await waitFor(() => expect(container.querySelectorAll(".entry--activity")).toHaveLength(0));
		expect(await getEntry(today(), "standard-arms")).toBeUndefined();
	});

	it("duplicates an entry to another day: pick the day, then save", async () => {
		await startLocal();
		await saveEntry(today(), "standard-arms", {
			date: today(),
			targetId: "standard-arms",
			intensity: 2,
			recovery: 1,
			params: { "arms-sets": 5, "arms-reps": 10, "arms-kg": 20, "arms-done": true },
		});
		const { container } = await renderAt(Tracker, { url: "/" });
		await waitFor(() => expect(container.querySelectorAll(".entry--activity")).toHaveLength(1));

		await userEvent.click(container.querySelector(".entry--activity"));
		await userEvent.click(await screen.findByRole("button", { name: "Duplicate" }));
		// The menu is gone and the cells wait for a pick
		await waitFor(() => expect(globalThis.document.querySelector(".modal")).toBeNull());
		expect(container.querySelectorAll(".entry--selecting").length).toBeGreaterThan(0);

		// Yesterday's arms cell: the column before today's, same row
		const todayColumn = container.querySelector(".tracker-column--today");
		const yesterdayColumn = todayColumn.previousElementSibling;
		await userEvent.click(
			yesterdayColumn.querySelectorAll(".tracker-column__cell")[1].querySelector(".entry")
		);

		expect(await screen.findByRole("heading", { name: "New Exercise" })).toBeVisible();
		// The menu starts from the copied values
		expect(within(globalThis.document.querySelector(".modal")).getByLabelText("sets")).toHaveValue(
			5
		);
		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(async () =>
			expect((await getEntry(dayOffset(-1), "standard-arms"))?.params["arms-sets"]).toBe(5)
		);
	});
});

describe("Tracker sync indicator", () => {
	it("says how many changes the server refused", async () => {
		await startLocal();
		await db.outbox.update("protocol:standard", { rejected: true });
		await db.meta.delete("mode"); // an account device: the indicator isn't "Sync disabled"
		await db.meta.put({ key: "mode", value: "account" });
		await renderAt(Tracker, { url: "/" });
		expect(await screen.findByAltText("1 change couldn't be sent")).toBeVisible();
	});
});

describe("Tracker table keyboard access (#115)", () => {
	it("exposes the scrollable table as a focusable, named region", async () => {
		await startLocal();
		await renderAt(Tracker, { url: "/" });

		const region = screen.getByRole("region", { name: "Tracker table" });
		expect(region).toHaveAttribute("tabindex", "0");
		region.focus();
		expect(region).toHaveFocus();
	});
});
