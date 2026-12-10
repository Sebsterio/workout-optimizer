// Duplicate (spec: tracker.md, D-1 to D-5), written before the code: expected to fail until #162 builds the pick mode, the
// confirmation and the new modal (and #161 the record shapes the tests seed).
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
	FUTURE,
	MEDIUM_LEVEL,
	NOW,
	PAST,
	ROW,
	SQUATS,
	cellButton,
	entryOf,
	entryRecords,
	fixToday,
	line,
	lineItems,
	openCell,
	setupTracker,
	sleep,
	stored,
} from "./entry-support.js";

fixToday();

const log = line({ "m-sets": 3, "m-reps": 10, "m-kg": 20 });
const plan = line({ "m-sets": 4, "m-reps": 8, "m-kg": 25 }, false);
// The source: today's squats, a log and a plan, a done level and notes
const source = [NOW, SQUATS.id, { details: [log, plan], level: MEDIUM_LEVEL, notes: "Heavy day" }];

const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
const button = (scope, name) => within(scope).getByRole("button", { name });
const startDuplicate = async (user, container) => {
	const dialog = await openCell(user, container, NOW, ROW.squats);
	await user.click(button(dialog, "Duplicate"));
	await closed();
};
const pick = async (user, container, offset) => {
	await user.click(cellButton(container, offset, ROW.squats));
};
const notesOf = (dialog) => within(dialog).getByRole("textbox", { name: "Notes" });

describe("Duplicate", () => {
	it.fails(
		"#162: D-1: Duplicate hides the modal and shows a banner with Cancel; Cancel brings the source's modal back",
		async () => {
			const { container, user } = await setupTracker([source]);
			await startDuplicate(user, container);

			const banner = await screen.findByRole("status");
			expect(banner).toHaveTextContent("Pick a day to copy to");
			expect(screen.queryByRole("dialog")).toBeNull();
			await user.click(button(banner, "Cancel"));

			const dialog = await screen.findByRole("dialog");
			expect(notesOf(dialog)).toHaveValue("Heavy day");
			expect(screen.queryByRole("status")).toBeNull();
		}
	);

	it.fails("#162: D-1: Escape cancels the pick mode, and the source's modal returns", async () => {
		const { container, user } = await setupTracker([source]);
		await startDuplicate(user, container);
		await screen.findByText("Pick a day to copy to");

		await user.keyboard("{Escape}");
		const dialog = await screen.findByRole("dialog");
		expect(notesOf(dialog)).toHaveValue("Heavy day");
		expect(screen.queryByText("Pick a day to copy to")).toBeNull();
	});

	it.fails("#162: D-1: the next cell clicked is the destination", async () => {
		const { container, user } = await setupTracker([source]);
		await startDuplicate(user, container);
		await screen.findByText("Pick a day to copy to");
		await pick(user, container, PAST);

		const dialog = await screen.findByRole("dialog");
		expect(within(dialog).getByText("squats")).toBeVisible();
		expect(dialog.textContent).toMatch(/\b9\b/); // yesterday, the 9th
		expect(screen.queryByText("Pick a day to copy to")).toBeNull();
	});

	it.fails(
		"#162: D-2: the modal reopens on the destination prefilled with the lines, the level with its state and the notes",
		async () => {
			const { container, user } = await setupTracker([source]);
			await startDuplicate(user, container);
			await pick(user, container, PAST);

			const dialog = await screen.findByRole("dialog");
			expect(notesOf(dialog)).toHaveValue("Heavy day");
			const [first, second] = lineItems(dialog);
			expect(lineItems(dialog)).toHaveLength(2);
			expect(within(first).getByRole("spinbutton", { name: "sets" })).toHaveValue(3);
			expect(within(first).getByRole("checkbox", { name: "Done" })).toBeChecked();
			expect(within(second).getByRole("spinbutton", { name: "sets" })).toHaveValue(4);
			expect(within(second).getByRole("checkbox", { name: "Done" })).not.toBeChecked();
			const medium = within(within(dialog).getByRole("group", { name: "Level" })).getByRole(
				"button",
				{ name: /^Medium/ }
			);
			expect(medium).toHaveAttribute("aria-pressed", "true");
		}
	);

	it.fails(
		"#162: D-2: nothing is written until Save; Cancel leaves the destination as it was",
		async () => {
			const { container, user } = await setupTracker([source]);
			await startDuplicate(user, container);
			await pick(user, container, PAST);

			const dialog = await screen.findByRole("dialog");
			await sleep(50);
			expect(await stored(PAST, SQUATS.id)).toBeFalsy();
			await user.click(button(dialog, "Cancel"));
			await closed();
			await sleep(50);
			expect(await stored(PAST, SQUATS.id)).toBeFalsy();
			expect(await entryRecords()).toHaveLength(1);
		}
	);

	it.fails("#162: D-2: Save writes the copy to the destination, and the source stays", async () => {
		const { container, user, seeded } = await setupTracker([source]);
		await startDuplicate(user, container);
		await pick(user, container, PAST);
		const dialog = await screen.findByRole("dialog");
		await user.click(button(dialog, "Save"));
		await closed();

		await waitFor(async () =>
			expect(await stored(PAST, SQUATS.id)).toEqual(
				entryOf(PAST, SQUATS.id, { details: [log, plan], level: MEDIUM_LEVEL, notes: "Heavy day" })
			)
		);
		expect(await stored(NOW, SQUATS.id)).toEqual(seeded[0]);
	});

	it.fails(
		"#162: D-3: a destination that already holds an entry asks for confirmation; Continue opens the modal on the copy, and Save replaces the entry",
		async () => {
			const old = line({ "m-sets": 9, "m-reps": 9, "m-kg": 9 });
			const { container, user } = await setupTracker([
				source,
				[PAST, SQUATS.id, { details: [old], notes: "old entry" }],
			]);
			await startDuplicate(user, container);
			await pick(user, container, PAST);

			const ask = await screen.findByRole("alertdialog");
			expect(screen.queryByRole("dialog")).toBeNull();
			await sleep(50);
			expect((await stored(PAST, SQUATS.id)).notes).toBe("old entry"); // nothing written yet
			await user.click(button(ask, "Continue"));

			const dialog = await screen.findByRole("dialog");
			expect(notesOf(dialog)).toHaveValue("Heavy day");
			expect(lineItems(dialog)).toHaveLength(2);
			await sleep(50);
			expect((await stored(PAST, SQUATS.id)).notes).toBe("old entry"); // still not written
			await user.click(button(dialog, "Save"));
			await closed();

			await waitFor(async () =>
				expect(await stored(PAST, SQUATS.id)).toEqual(
					entryOf(PAST, SQUATS.id, {
						details: [log, plan],
						level: MEDIUM_LEVEL,
						notes: "Heavy day",
					})
				)
			);
		}
	);

	it.fails("#162: D-3: Cancel in the confirmation leaves the destination as it was", async () => {
		const old = line({ "m-sets": 9, "m-reps": 9, "m-kg": 9 });
		const { container, user, seeded } = await setupTracker([
			source,
			[PAST, SQUATS.id, { details: [old], notes: "old entry" }],
		]);
		await startDuplicate(user, container);
		await pick(user, container, PAST);

		const ask = await screen.findByRole("alertdialog");
		await user.click(button(ask, "Cancel"));
		await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
		await sleep(50);
		expect(await stored(PAST, SQUATS.id)).toEqual(seeded[1]);
	});

	it.fails("#162: D-4: the copy keeps every state, on a past day too", async () => {
		const planned = { ...MEDIUM_LEVEL, done: false };
		const { container, user } = await setupTracker([
			[NOW, SQUATS.id, { details: [log, plan], level: planned }],
		]);
		await startDuplicate(user, container);
		await pick(user, container, PAST);
		const dialog = await screen.findByRole("dialog");
		await user.click(button(dialog, "Save"));
		await closed();

		await waitFor(async () => {
			const copy = await stored(PAST, SQUATS.id);
			expect(copy.details.map((l) => l.done)).toEqual([true, false]);
			expect(copy.level).toEqual(planned);
		});
	});

	it.fails(
		"#162: D-4: on a future day, logs become plans and a done level becomes planned",
		async () => {
			const { container, user } = await setupTracker([source]);
			await startDuplicate(user, container);
			await pick(user, container, FUTURE);
			const dialog = await screen.findByRole("dialog");
			for (const item of lineItems(dialog))
				expect(within(item).getByRole("checkbox", { name: "Done" })).not.toBeChecked();
			await user.click(button(dialog, "Save"));
			await closed();

			await waitFor(async () => {
				const copy = await stored(FUTURE, SQUATS.id);
				expect(copy.details).toEqual([{ ...log, done: false }, plan]);
				expect(copy.level).toEqual({ ...MEDIUM_LEVEL, done: false });
				expect(copy.notes).toBe("Heavy day");
			});
		}
	);

	it.fails(
		"#162: D-5: Duplicate first saves the source's unsaved edits, so the copy matches what was on screen",
		async () => {
			const { container, user } = await setupTracker([source]);
			const dialog = await openCell(user, container, NOW, ROW.squats);
			const notes = notesOf(dialog);
			await user.clear(notes);
			await user.type(notes, "Edited, not saved");
			await user.click(button(dialog, "Duplicate"));
			await closed();

			await waitFor(async () =>
				expect((await stored(NOW, SQUATS.id)).notes).toBe("Edited, not saved")
			);
			await pick(user, container, PAST);
			const copyDialog = await screen.findByRole("dialog");
			expect(notesOf(copyDialog)).toHaveValue("Edited, not saved");
		}
	);
});
