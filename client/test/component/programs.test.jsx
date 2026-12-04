// The Programs page (routes "/programs" -> redirect, "/programs/private", "/programs/public"; main container:
// containers/programs).
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import Programs from "@/containers/programs";

import { makeStore, renderAt } from "./render.jsx";
import { offline, withStandardProgram } from "./seed.js";
import { server } from "./server.js";

const PATH = "/programs/:list?";

// What the API returns for a public program: fields are a JSON string
const remoteProgram = (id, name, author) => ({
	id,
	name,
	author,
	description: `${name} description`,
	dateModified: "2024-05-01T00:00:00.000Z",
	fields: JSON.stringify([{ name: "arms" }]),
});

describe("Programs page, private list", () => {
	it("lists the saved programs with their actions; the only (standard) program can't be deleted", () => {
		const store = makeStore();
		withStandardProgram(store);
		renderAt(Programs, { url: "/programs/private", path: PATH, store });

		expect(screen.getByRole("heading", { name: "Programs Page" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Private" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Public" })).toBeEnabled();
		expect(screen.getByText("Standard program")).toBeVisible();
		expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Duplicate" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Edit" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Activate" })).toBeDisabled();
	});

	it("redirects /programs to the private list", () => {
		const store = makeStore();
		withStandardProgram(store);
		renderAt(Programs, { url: "/programs", path: PATH, store });
		expect(screen.getByRole("button", { name: "Private" })).toBeDisabled();
	});

	it("selects the program for editing when Edit is clicked", async () => {
		const store = makeStore();
		withStandardProgram(store);
		offline(store);
		renderAt(Programs, { url: "/programs/private", path: PATH, store });
		await userEvent.click(screen.getByRole("button", { name: "Edit" }));
		expect(store.getState().programs.editing).toBe("standard");
	});
});

describe("Programs page, public list", () => {
	it("downloads the public programs and lists them with their authors", async () => {
		let requests = 0;
		server.use(
			http.get("*/api/programs/public", () => {
				requests++;
				return HttpResponse.json([remoteProgram("a1", "Strength 5x5", "Bob")]);
			})
		);
		const store = makeStore();
		withStandardProgram(store);
		renderAt(Programs, { url: "/programs/public", path: PATH, store });

		expect(await screen.findByText("Strength 5x5")).toBeVisible();
		expect(screen.getByText("Bob")).toBeVisible();
		expect(screen.getByRole("button", { name: "View" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "More" })).toBeVisible();
		expect(requests).toBe(1);
	});

	it("shows the server's message when there are no public programs", async () => {
		server.use(
			http.get("*/api/programs/public", () =>
				HttpResponse.json({ msg: "No programs found" }, { status: 404 })
			)
		);
		const store = makeStore();
		withStandardProgram(store);
		renderAt(Programs, { url: "/programs/public", path: PATH, store });

		await waitFor(() => expect(store.getState().error.msg).toBe("No programs found"));
		expect(screen.getByRole("button", { name: "More" })).toBeVisible();
	});

	it("opens the program preview in the modal when View is clicked", async () => {
		server.use(
			http.get("*/api/programs/public", () =>
				HttpResponse.json([remoteProgram("a1", "Strength 5x5", "Bob")])
			)
		);
		const store = makeStore();
		withStandardProgram(store);
		renderAt(Programs, { url: "/programs/public", path: PATH, store });

		await userEvent.click(await screen.findByRole("button", { name: "View" }));
		expect(store.getState().modal).toMatchObject({ isOpen: true, mode: "program" });
		expect(store.getState().modal.data.name).toBe("Strength 5x5");
	});
});
