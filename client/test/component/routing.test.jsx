// Routing: the route table (client/src/routes), the not-found view, the error boundary and the two guards.
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it } from "vitest";

import { Guarded, RequireAccount, RouteErrorBoundary } from "@/containers/guards";
import { addLocalSavedProgram } from "@/state/programs/programs.actions";

import { getPath, makeStore, renderApp, renderAt } from "./render.jsx";
import { signedIn, withStandardProgram } from "./seed.js";

const notFound = () => screen.getByRole("heading", { name: "Page not found" });

const withProgram = () => {
	const store = makeStore();
	withStandardProgram(store);
	store.dispatch(
		addLocalSavedProgram({
			id: "p1",
			name: "My program",
			description: "",
			isPublic: false,
			fields: [{ name: "arms" }],
		})
	);
	return store;
};

describe("Route table", () => {
	it("shows the not-found view, with a link home, for an unknown URL", () => {
		renderApp("/nowhere", { store: withProgram() });
		expect(notFound()).toBeVisible();
		expect(screen.getByRole("link", { name: "Go to the tracker" })).toHaveAttribute("href", "/");
	});

	it("shows the not-found view for a program id that isn't saved (no crash)", () => {
		renderApp("/programs/does-not-exist/edit", { store: withProgram() });
		expect(notFound()).toBeVisible();
		expect(screen.queryByRole("heading", { name: "Edit Program" })).toBeNull();
	});

	it("opens the editor for a saved program id", () => {
		renderApp("/programs/p1/edit", { store: withProgram() });
		expect(screen.getByLabelText("Program Name:")).toHaveValue("My program");
	});

	it("redirects /programs to the private list", () => {
		renderApp("/programs", { store: withProgram() });
		expect(getPath()).toBe("/programs/private");
	});

	it("redirects the old /edit-program URL to the private programs list", () => {
		renderApp("/edit-program", { store: withProgram() });
		expect(getPath()).toBe("/programs/private");
		expect(screen.getByRole("heading", { name: "Programs Page" })).toBeVisible();
	});

	// RR stores the index of the current entry in globalThis.history.state; MemoryRouter doesn't, so tests set it
	afterEach(() => globalThis.history.replaceState(null, ""));

	it("Done returns to the programs list when the editor was opened directly", async () => {
		globalThis.history.replaceState({ idx: 0 }, "");
		renderApp("/programs/p1/edit", { store: withProgram() });
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(getPath()).toBe("/programs/private");
	});

	it("Done goes back to the previous page when there is one", async () => {
		globalThis.history.replaceState({ idx: 2 }, "");
		// The previous page differs from the fallback (/programs/private), so this tells going back from the fallback.
		renderApp(["/", "/statistics", "/programs/p1/edit"], { store: withProgram() });
		await userEvent.click(screen.getByRole("button", { name: "Done" }));
		expect(getPath()).toBe("/statistics");
	});
});

describe("Start guard", () => {
	it("shows the start page, at any URL, until the user signs in or chooses local mode", () => {
		renderApp("/programs/private", { store: makeStore(), start: false });
		expect(screen.getByRole("button", { name: /offline|local/i })).toBeVisible();
		expect(screen.queryByRole("heading", { name: "Programs Page" })).toBeNull();
	});
});

describe("Error boundary", () => {
	const Boom = ({ explode }) => {
		if (explode.current) throw new Error("boom");
		return <p>All fine</p>;
	};

	it("shows a recoverable message instead of a blank page, and Try again re-renders", async () => {
		globalThis.expectedConsole.push(/boom|The above error occurred/);
		const explode = { current: true };
		renderAt(() => (
			<RouteErrorBoundary resetKey="a">
				<Boom explode={explode} />
			</RouteErrorBoundary>
		));
		expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
		expect(screen.getByRole("link", { name: "Go to the tracker" })).toHaveAttribute("href", "/");

		explode.current = false;
		await userEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(screen.getByText("All fine")).toBeVisible();
	});

	it("resets when the location changes", async () => {
		globalThis.expectedConsole.push(/boom|The above error occurred/);
		const Page = () => {
			const { pathname } = useLocation();
			if (pathname === "/bad") throw new Error("boom");
			return <p>Page {pathname}</p>;
		};
		renderAt(
			() => (
				<Guarded>
					<Page />
				</Guarded>
			),
			{ url: "/bad", path: "*" }
		);
		expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
		// The link home changes the location, which clears the error
		await userEvent.click(screen.getByRole("link", { name: "Go to the tracker" }));
		expect(screen.getByText("Page /")).toBeVisible();
	});
});

describe("Account guard", () => {
	const renderGuarded = (store) =>
		renderAt(
			() => (
				<Routes>
					<Route element={<RequireAccount />}>
						<Route path="*" element={<p>Members only</p>} />
					</Route>
				</Routes>
			),
			{ url: "/secret", path: "*", store }
		);

	it("renders the child route when signed in", () => {
		const store = makeStore();
		signedIn(store);
		renderGuarded(store);
		expect(screen.getByText("Members only")).toBeVisible();
	});

	it("shows a message with a link to /account otherwise", () => {
		renderGuarded(makeStore());
		expect(screen.queryByText("Members only")).toBeNull();
		expect(screen.getByRole("link", { name: "Go to the account page" })).toHaveAttribute(
			"href",
			"/account"
		);
	});
});
