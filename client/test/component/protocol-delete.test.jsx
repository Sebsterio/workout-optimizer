// Deleting protocols and targets, hidden targets and Add target (spec: protocols.md, P-6, P-17, P-20, P-21, P-22),
// written before the code: expected to fail until #163 builds the dialogs and the editor's new controls (and #161 the
// record shapes, hidden targets and data deletion the tests seed and check).
import { getProtocol, listSavedProtocols } from "@/data/protocols.ts";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { NOW, SECRET, SQUATS, STRETCH, seedEntry, sleep, stored } from "./entry-support.js";
import { renderApp } from "./render.jsx";
import { startLocal, withProtocol } from "./seed.js";

const OWN = "00000000-0000-4000-8000-0000000000b1"; // squats, secret (hidden), stretch
const OTHER = "00000000-0000-4000-8000-0000000000b2"; // stretch: shares it with OWN

// Two protocols and one entry for each of OWN's targets, today
const seed = async () => {
	await startLocal();
	await withProtocol(OWN, {
		name: "Own protocol",
		sources: [],
		targets: [SQUATS, SECRET, STRETCH],
	});
	await withProtocol(OTHER, { name: "Other protocol", sources: [], targets: [STRETCH] });
	for (const t of [SQUATS, SECRET, STRETCH])
		await seedEntry(NOW, t.id, { notes: `entry of ${t.name}` });
};
const names = async (id) => (await getProtocol(id)).targets.map((t) => t.name);
const askDialog = () => screen.findByRole("alertdialog");
const pressIn = (dialog, name) => userEvent.click(within(dialog).getByRole("button", { name }));
const rowOf = async (text) => (await screen.findByText(text)).closest(".snippet");
const notShown = (text) => {
	const element = screen.queryByText(text);
	if (element) expect(element).not.toBeVisible();
};

describe("Deleting a protocol (P-6)", () => {
	const openAsk = async () => {
		await seed();
		await renderApp("/protocols/private");
		await userEvent.click(
			within(await rowOf("Own protocol")).getByRole("button", { name: "Delete" })
		);
		return askDialog();
	};

	it.fails(
		"#163: P-6: Delete asks with Cancel, Delete protocol keep data, and Delete protocol and data; Cancel changes nothing",
		async () => {
			const ask = await openAsk();
			for (const name of ["Cancel", "Delete protocol, keep data", "Delete protocol and data"])
				expect(within(ask).getByRole("button", { name })).toBeVisible();
			expect(await getProtocol(OWN)).toBeTruthy(); // nothing happens before the choice

			await pressIn(ask, "Cancel");
			await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
			await sleep(50);
			expect(await names(OWN)).toEqual(["squats", "secret", "stretch"]);
			for (const t of [SQUATS, SECRET, STRETCH]) expect(await stored(NOW, t.id)).toBeTruthy();
			expect(screen.getByText("Own protocol")).toBeVisible();
		}
	);

	it.fails(
		"#163: P-6: Delete protocol, keep data deletes the protocol and keeps the entries of its targets",
		async () => {
			const ask = await openAsk();
			await pressIn(ask, "Delete protocol, keep data");

			await waitFor(async () => expect(await getProtocol(OWN)).toBeFalsy());
			await waitFor(() => expect(screen.queryByText("Own protocol")).toBeNull());
			for (const t of [SQUATS, SECRET, STRETCH]) expect(await stored(NOW, t.id)).toBeTruthy();
		}
	);

	it.fails(
		"#163: P-6: Delete protocol and data also deletes the entries of its targets, except those another saved protocol still holds",
		async () => {
			const ask = await openAsk();
			await pressIn(ask, "Delete protocol and data");

			await waitFor(async () => expect(await getProtocol(OWN)).toBeFalsy());
			await waitFor(async () => expect(await stored(NOW, SQUATS.id)).toBeFalsy());
			expect(await stored(NOW, SECRET.id)).toBeFalsy();
			expect(await stored(NOW, STRETCH.id)).toBeTruthy(); // OTHER holds stretch
			expect(await getProtocol(OTHER)).toBeTruthy();
		}
	);
});

describe("Protocol editor: Add target (P-17)", () => {
	const openEditor = async () => {
		await seed();
		await renderApp(`/protocols/${OWN}/edit`);
		await screen.findByRole("heading", { name: "Edit Protocol" });
	};
	const modal = () => within(globalThis.document.querySelector(".modal"));

	it.fails(
		"#163: P-17: Add target sits at the end of the target list; it adds a blank target at the end and opens its editor",
		async () => {
			await openEditor();
			const add = screen.getByRole("button", { name: "Add target" });
			const last = (await rowOf("stretch")) ?? null;
			expect(
				last.compareDocumentPosition(add) & globalThis.Node.DOCUMENT_POSITION_FOLLOWING
			).toBeTruthy();

			await userEvent.click(add);
			await screen.findByRole("button", { name: "Metrics" }); // the target editor is open
			const name = screen.getByLabelText("name");
			await userEvent.clear(name);
			await userEvent.type(name, "calves");
			await userEvent.click(screen.getByRole("button", { name: "Metrics" }));
			await userEvent.click(screen.getByRole("button", { name: "New metric" }));
			await userEvent.click(modal().getByRole("button", { name: "Save" }));

			await waitFor(async () =>
				expect(await names(OWN)).toEqual(["squats", "secret", "stretch", "calves"])
			);
			const added = (await getProtocol(OWN)).targets.at(-1);
			expect(added.metrics.length + added.levels.length).toBeGreaterThan(0);
		}
	);

	it.fails("#163: P-17: Cancel in the new target's editor discards the target", async () => {
		await openEditor();
		const before = globalThis.document.querySelectorAll(".snippet").length;
		await userEvent.click(screen.getByRole("button", { name: "Add target" }));
		await screen.findByRole("button", { name: "Metrics" });
		await userEvent.click(modal().getByRole("button", { name: "Cancel" }));

		await waitFor(() => expect(globalThis.document.querySelector(".modal")).toBeNull());
		await sleep(50);
		expect(await names(OWN)).toEqual(["squats", "secret", "stretch"]);
		expect(globalThis.document.querySelectorAll(".snippet")).toHaveLength(before);
	});
});

describe("Protocol editor: deleting a target (P-21)", () => {
	const openAsk = async (targetName) => {
		await seed();
		await renderApp(`/protocols/${OWN}/edit`);
		await userEvent.click(within(await rowOf(targetName)).getByRole("button", { name: "Delete" }));
		return askDialog();
	};

	it.fails(
		"#163: P-21: Delete asks with Cancel, Hide, Archive and Delete; Cancel changes nothing",
		async () => {
			const ask = await openAsk("squats");
			for (const name of ["Cancel", "Hide", "Archive", "Delete"])
				expect(within(ask).getByRole("button", { name })).toBeVisible();
			await sleep(50);
			expect(await names(OWN)).toEqual(["squats", "secret", "stretch"]); // nothing happens before the choice

			await pressIn(ask, "Cancel");
			await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
			await sleep(50);
			expect(await names(OWN)).toEqual(["squats", "secret", "stretch"]);
			expect(await stored(NOW, SQUATS.id)).toBeTruthy();
		}
	);

	it.fails(
		"#163: P-21: Hide keeps the target in the protocol, hidden and in place, with its entries",
		async () => {
			const ask = await openAsk("squats");
			await pressIn(ask, "Hide");

			await waitFor(async () => expect((await getProtocol(OWN)).targets[0].hidden).toBe(true));
			expect(await names(OWN)).toEqual(["squats", "secret", "stretch"]);
			expect(await stored(NOW, SQUATS.id)).toBeTruthy();
			await waitFor(() => notShown("squats")); // listed only under Hidden, collapsed
		}
	);

	it.fails(
		"#163: P-21: Archive takes the target out of the protocol and keeps its entries",
		async () => {
			const ask = await openAsk("squats");
			await pressIn(ask, "Archive");

			await waitFor(async () => expect(await names(OWN)).toEqual(["secret", "stretch"]));
			await sleep(50);
			expect(await stored(NOW, SQUATS.id)).toBeTruthy();
		}
	);

	it.fails(
		"#163: P-21: Delete takes the target out of the protocol and deletes its entries",
		async () => {
			const ask = await openAsk("squats");
			await pressIn(ask, "Delete");

			await waitFor(async () => expect(await names(OWN)).toEqual(["secret", "stretch"]));
			await waitFor(async () => expect(await stored(NOW, SQUATS.id)).toBeFalsy());
			expect(await stored(NOW, STRETCH.id)).toBeTruthy(); // other targets' entries stay
		}
	);

	it.fails(
		"#163: P-21: Delete keeps the entries of a target that another saved protocol still holds",
		async () => {
			const ask = await openAsk("stretch");
			await pressIn(ask, "Delete");

			await waitFor(async () => expect(await names(OWN)).toEqual(["squats", "secret"]));
			await sleep(50);
			expect(await stored(NOW, STRETCH.id)).toBeTruthy(); // OTHER holds stretch
		}
	);
});

describe("Protocol editor: hidden targets (P-20, P-22)", () => {
	const openEditor = async () => {
		await seed();
		await renderApp(`/protocols/${OWN}/edit`);
		await screen.findByRole("heading", { name: "Edit Protocol" });
	};

	it.fails(
		"#163: P-20: hidden targets are in a collapsed Hidden section, each with Show, which returns it to the end of the list",
		async () => {
			await openEditor();
			const toggle = screen.getByRole("button", { name: /^Hidden/ });
			expect(toggle).toHaveAttribute("aria-expanded", "false");
			notShown("secret");
			expect(screen.getByText("squats")).toBeVisible(); // the visible targets are listed as before

			await userEvent.click(toggle);
			expect(toggle).toHaveAttribute("aria-expanded", "true");
			const row = await rowOf("secret");
			expect(row).toBeVisible();
			await userEvent.click(within(row).getByRole("button", { name: "Show" }));

			await waitFor(async () => expect(await names(OWN)).toEqual(["squats", "stretch", "secret"]));
			expect((await getProtocol(OWN)).targets.at(-1).hidden).toBeFalsy();
		}
	);

	it.fails("#163: P-22: Show restores a hidden target with its history", async () => {
		await openEditor();
		await userEvent.click(screen.getByRole("button", { name: /^Hidden/ }));
		await userEvent.click(within(await rowOf("secret")).getByRole("button", { name: "Show" }));

		await waitFor(async () => expect((await getProtocol(OWN)).targets.at(-1).name).toBe("secret"));
		expect((await stored(NOW, SECRET.id)).notes).toBe("entry of secret");
	});

	it.fails("#163: P-22: duplicating a protocol keeps its hidden targets hidden", async () => {
		await seed();
		await renderApp("/protocols/private");
		await userEvent.click(
			within(await rowOf("Own protocol")).getByRole("button", { name: "Duplicate" })
		);

		await screen.findByText("Own protocol (copy)");
		const copy = (await listSavedProtocols()).find((p) => p.name === "Own protocol (copy)");
		expect(copy.targets.find((t) => t.id === SECRET.id).hidden).toBe(true);
		expect(copy.targets.find((t) => t.id === SQUATS.id).hidden).toBeFalsy();
	});
});
