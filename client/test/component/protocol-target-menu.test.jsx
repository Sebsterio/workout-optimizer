// The "Edit Target" modal (opened from the tracker or the protocol editor; container: containers/protocol-target-menu).
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import ProtocolTargetMenu from "@/containers/protocol-target-menu";

import { renderAt } from "./render.jsx";
import { savedProtocol, startLocal, target, withProtocol } from "./seed.js";

const arms = target("standard-arms", "arms", { description: "Curls and dips" });
const back = target("standard-back", "back");

const renderMenu = async (menuTarget = arms) => {
	await startLocal();
	await withProtocol("p1", {
		name: "My protocol",
		targets: [menuTarget, back],
	});
	const closeModal = () => {};
	await renderAt(
		() => (
			<ProtocolTargetMenu data={{ protocolId: "p1", target: menuTarget }} closeModal={closeModal} />
		),
		{
			url: "/protocols/p1/edit",
		}
	);
	await screen.findByRole("heading", { name: "Edit Target" });
};

describe("Edit Target modal", () => {
	it("shows the tabs and the target's labelled name and description", async () => {
		await renderMenu();
		for (const tab of ["Description", "Icon", "Metrics", "Levels"]) {
			expect(screen.getByRole("button", { name: tab })).toBeVisible();
		}
		expect(screen.getByLabelText("name")).toHaveValue("arms");
		expect(screen.getByLabelText("description")).toHaveValue("Curls and dips");
	});

	it("saves a renamed target into the protocol, keeping the target's id", async () => {
		await renderMenu();
		const name = screen.getByLabelText("name");
		await userEvent.clear(name);
		await userEvent.type(name, "biceps");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () =>
			expect((await savedProtocol("p1")).data.targets.map((f) => [f.id, f.name])).toEqual([
				["standard-arms", "biceps"],
				["standard-back", "back"],
			])
		);
	});

	it("P-22: saving an edited target keeps its hidden flag", async () => {
		await renderMenu({ ...arms, hidden: true });
		const name = screen.getByLabelText("name");
		await userEvent.clear(name);
		await userEvent.type(name, "biceps");
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () =>
			expect((await savedProtocol("p1")).data.targets[0]).toMatchObject({
				id: "standard-arms",
				name: "biceps",
				hidden: true,
			})
		);
	});

	it("lets a target keep its own name while editing it (names are unique among the other targets)", async () => {
		await renderMenu();
		const name = screen.getByLabelText("name");
		await userEvent.clear(name);
		await userEvent.type(name, "arms");
		expect(name).toHaveValue("arms");
	});

	it("adds a metric with a stable id, typed as a number with default 1, and keeps it when saved", async () => {
		await renderMenu();
		await userEvent.click(screen.getByRole("button", { name: "Metrics" }));
		await userEvent.click(screen.getByRole("button", { name: "New metric" }));
		await userEvent.click(screen.getByRole("button", { name: "Save" }));

		await waitFor(async () => {
			const saved = (await savedProtocol("p1")).data.targets[0];
			expect(saved.metrics.map((p) => p.label)).toEqual(["sets", "warm", "new"]);
			expect(saved.metrics[2]).toMatchObject({ type: "number", default: 1 });
			expect(saved.metrics[2].id).toMatch(/^[A-Za-z0-9_-]{1,36}$/);
		});
	});
});
