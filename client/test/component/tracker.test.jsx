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
			details: [{ values: { "arms-sets": 3, "arms-reps": 10, "arms-kg": 20 }, done: true }],
			level: { levelId: "arms-level-2", intensity: 2, recovery: 1, done: true },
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
			details: [],
			level: { levelId: "arms-level-3", intensity: 3, recovery: 2, done: true },
		});
		const { container } = await renderAt(Tracker, { url: "/" });

		// Yesterday's entry with 2 days of recovery: the recovery shows today and tomorrow
		await waitFor(() => expect(container.querySelectorAll(".entry--recovery")).toHaveLength(2));
	});

	it("bridge until #162: logs an exercise through the entry menu: a new line holds every input, defaults included", async () => {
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

		await userEvent.clear(modal.getByLabelText("kg"));
		await userEvent.type(modal.getByLabelText("kg"), "25");
		await userEvent.click(modal.getByRole("button", { name: /^Medium Recovery:/ }));

		await waitFor(async () =>
			expect(await getEntry(today(), "standard-arms")).toEqual({
				date: today(),
				targetId: "standard-arms",
				details: [{ values: { "arms-sets": 1, "arms-reps": 10, "arms-kg": 25 }, done: true }],
				level: { levelId: "arms-level-2", intensity: 2, recovery: 1, done: true },
			})
		);
		await waitFor(() => expect(container.querySelectorAll(".entry--activity")).toHaveLength(1));
	});

	// The bridge's rules until #162: the inputs edit the first line, and a level left untouched keeps its snapshot
	const openArms = async (container) => {
		const cell = container
			.querySelectorAll(".tracker-column--today .tracker-column__cell")[1]
			.querySelector(".entry");
		await userEvent.click(cell);
		await screen.findByRole("heading", { name: /Exercise$/ });
	};

	it("M-22: saving an untouched new entry writes nothing", async () => {
		await startLocal();
		const { container } = await renderAt(Tracker, { url: "/" });
		await screen.findByText("arms");

		await openArms(container);
		await userEvent.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(globalThis.document.querySelector(".modal")).toBeNull());
		expect(await db.entries.count()).toBe(0);
	});

	it("bridge until #162: the inputs edit the first line's values; the other lines and their states stay", async () => {
		await startLocal();
		const plan = { values: { "arms-sets": 2, "arms-reps": 6, "arms-kg": 30 }, done: false };
		await saveEntry(today(), "standard-arms", {
			date: today(),
			targetId: "standard-arms",
			details: [{ values: { "arms-sets": 3, "arms-reps": 10, "arms-kg": 20 }, done: false }, plan],
			level: null,
		});
		const { container } = await renderAt(Tracker, { url: "/" });
		await waitFor(() => expect(container.querySelector(".entry__details")).not.toBeNull());

		await openArms(container);
		expect(screen.getByLabelText("sets")).toHaveValue(3);
		await userEvent.clear(screen.getByLabelText("sets"));
		await userEvent.type(screen.getByLabelText("sets"), "4");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () =>
			expect((await getEntry(today(), "standard-arms")).details).toEqual([
				{ values: { "arms-sets": 4, "arms-reps": 10, "arms-kg": 20 }, done: false },
				plan,
			])
		);
	});

	it("M-21: a level left untouched keeps its snapshot, a planned state included", async () => {
		await startLocal();
		const level = { levelId: "arms-level-2", intensity: 2, recovery: 1, done: false };
		await saveEntry(today(), "standard-arms", {
			date: today(),
			targetId: "standard-arms",
			details: [],
			level,
			notes: "kept",
		});
		const { container } = await renderAt(Tracker, { url: "/" });
		await waitFor(() => expect(container.querySelectorAll(".entry--activity")).toHaveLength(1));

		await openArms(container);
		await userEvent.type(screen.getByPlaceholderText("Notes"), "!");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () =>
			expect((await getEntry(today(), "standard-arms")).notes).toBe("kept!")
		);
		expect((await getEntry(today(), "standard-arms")).level).toEqual(level);
	});

	it("M-21: a metric added to the target later is not written to the entry by a level tap", async () => {
		await startLocal();
		// The entry was saved while the target had two metrics (sets, reps); the third (kg) was added afterwards
		await saveEntry(today(), "standard-arms", {
			date: today(),
			targetId: "standard-arms",
			details: [{ values: { "arms-sets": 3, "arms-reps": 10 }, done: true }],
			level: null,
		});
		const { container } = await renderAt(Tracker, { url: "/" });
		await waitFor(() => expect(container.querySelector(".entry__details")).not.toBeNull());

		await openArms(container);
		expect(screen.getByLabelText("kg")).toHaveValue(null);
		await userEvent.click(screen.getByRole("button", { name: /^Medium Recovery:/ }));

		await waitFor(async () =>
			expect((await getEntry(today(), "standard-arms")).level?.levelId).toBe("arms-level-2")
		);
		expect((await getEntry(today(), "standard-arms")).details).toEqual([
			{ values: { "arms-sets": 3, "arms-reps": 10 }, done: true },
		]);
	});

	it("M-22: whitespace-only notes are dropped, and an entry left with nothing is removed", async () => {
		await startLocal();
		await saveEntry(today(), "standard-arms", {
			date: today(),
			targetId: "standard-arms",
			details: [],
			level: null,
			notes: "x",
		});
		const { container } = await renderAt(Tracker, { url: "/" });
		await openArms(container);
		const notes = screen.getByPlaceholderText("Notes");
		await userEvent.clear(notes);
		await userEvent.type(notes, "   ");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () => expect(await getEntry(today(), "standard-arms")).toBeUndefined());
	});

	it("deletes an entry from its menu", async () => {
		await startLocal();
		await saveEntry(today(), "standard-arms", {
			date: today(),
			targetId: "standard-arms",
			details: [],
			level: { levelId: "arms-level-1", intensity: 1, recovery: 0, done: true },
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
			details: [{ values: { "arms-sets": 5, "arms-reps": 10, "arms-kg": 20 }, done: true }],
			level: { levelId: "arms-level-2", intensity: 2, recovery: 1, done: true },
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
			expect((await getEntry(dayOffset(-1), "standard-arms"))?.details[0].values["arms-sets"]).toBe(
				5
			)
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
