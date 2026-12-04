// The Account page (route "/", shown instead of every page until the user signs in or goes offline, and at
// "/account"): its main container is the account page container, and the form is containers/account/components/auth-form.
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import Account from "@/containers/account";

import { makeStore, renderAt } from "./render.jsx";
import { signedIn } from "./seed.js";
import { server } from "./server.js";

describe("Account page", () => {
	it("offers log in, create account and use offline to a visitor", () => {
		renderAt(Account, { url: "/account" });
		expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Create account" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Use offline" })).toBeEnabled();
	});

	it("goes offline: 'Use offline' marks the user incognito", async () => {
		const { store } = renderAt(Account, { url: "/account" });
		await userEvent.click(screen.getByRole("button", { name: "Use offline" }));
		expect(store.getState().user.isIncognito).toBe(true);
	});

	it("shows the welcome heading and account actions when signed in", () => {
		const store = makeStore();
		signedIn(store);
		renderAt(Account, { url: "/account", store });
		expect(screen.getByRole("heading", { name: "Welcome, Ann" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Log out" })).toBeVisible();
		expect(screen.queryByRole("button", { name: "Log in" })).not.toBeInTheDocument();
	});

	it("labels the register form's fields, so they can be found by label (#66)", async () => {
		renderAt(Account, { url: "/account" });
		await userEvent.click(screen.getByRole("button", { name: "Create account" }));
		expect(screen.getByLabelText("Name")).toHaveAttribute("name", "name");
		expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
		expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
		expect(screen.getByRole("button", { name: "Register" })).toBeVisible();
	});

	it("gives every field of a form its own id, even with the same label in two forms (#66)", async () => {
		renderAt(Account, { url: "/account" });
		await userEvent.click(screen.getByRole("button", { name: "Create account" }));
		const ids = ["Name", "Email", "Password"].map((l) => screen.getByLabelText(l).id);
		expect(ids.every(Boolean)).toBe(true);
		expect(new Set(ids).size).toBe(3);
	});

	it("goes back from a form to the choices", async () => {
		renderAt(Account, { url: "/account" });
		await userEvent.click(screen.getByRole("button", { name: "Log in" }));
		expect(screen.getByRole("button", { name: "Login" })).toBeVisible();
		await userEvent.click(screen.getByRole("button", { name: "Back" }));
		expect(screen.getByRole("button", { name: "Create account" })).toBeVisible();
	});

	it("posts the login form and keeps the server's error message when the login fails", async () => {
		let body;
		server.use(
			http.post("*/api/auth/sign-in/email", async ({ request }) => {
				body = await request.json();
				return HttpResponse.json(
					{ code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid credentials" },
					{ status: 401 }
				);
			})
		);
		const { store } = renderAt(Account, { url: "/account" });

		await userEvent.click(screen.getByRole("button", { name: "Log in" }));
		await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
		await userEvent.type(screen.getByLabelText("Password"), "wrong-pass");
		await userEvent.click(screen.getByRole("button", { name: "Login" }));

		await waitFor(() => expect(store.getState().error.msg).toBe("Invalid credentials"));
		expect(body).toMatchObject({ email: "a@example.com", password: "wrong-pass" });
		expect(store.getState().user.isAuthenticated).toBe(false);
	});
});
