// The Account page (route "/", shown instead of every page until the user signs in or continues as a guest, and at
// "/account"): its main container is the account page container, and the form is containers/account/components/auth-form.
import { getMode } from "@/data/meta.ts";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";

import Account from "@/containers/account";

import { renderAt } from "./render.jsx";
import { startAccount, startLocal, user } from "./seed.js";
import { server } from "./server.js";

describe("Account page", () => {
	it("offers log in, create account and continue as guest to a visitor", async () => {
		await renderAt(Account, { url: "/account" });
		expect(screen.getByRole("button", { name: "Log in" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Create account" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Continue as guest" })).toBeEnabled();
	});

	it("continues as a guest: 'Continue as guest' sets the guest mode", async () => {
		await renderAt(Account, { url: "/account" });
		await userEvent.click(screen.getByRole("button", { name: "Continue as guest" }));
		await waitFor(async () => expect(await getMode()).toBe("guest"));
	});

	it("shows the welcome heading and account actions when signed in", async () => {
		await startAccount();
		await renderAt(Account, { url: "/account", user });
		expect(screen.getByRole("heading", { name: "Welcome, Ann" })).toBeVisible();
		expect(screen.getByRole("button", { name: "Log out" })).toBeVisible();
		expect(screen.queryByRole("button", { name: "Log in" })).not.toBeInTheDocument();
	});

	it("labels the register form's targets, so they can be found by label (#66)", async () => {
		await renderAt(Account, { url: "/account" });
		await userEvent.click(screen.getByRole("button", { name: "Create account" }));
		expect(screen.getByLabelText("Name")).toHaveAttribute("name", "name");
		expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
		expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
		expect(screen.getByRole("button", { name: "Register" })).toBeVisible();
	});

	it("gives every target of a form its own id, even with the same label in two forms (#66)", async () => {
		await renderAt(Account, { url: "/account" });
		await userEvent.click(screen.getByRole("button", { name: "Create account" }));
		const ids = ["Name", "Email", "Password"].map((l) => screen.getByLabelText(l).id);
		expect(ids.every(Boolean)).toBe(true);
		expect(new Set(ids).size).toBe(3);
	});

	it("goes back from a form to the choices", async () => {
		await renderAt(Account, { url: "/account" });
		await userEvent.click(screen.getByRole("button", { name: "Log in" }));
		expect(screen.getByRole("button", { name: "Login" })).toBeVisible();
		await userEvent.click(screen.getByRole("button", { name: "Back" }));
		expect(screen.getByRole("button", { name: "Create account" })).toBeVisible();
	});

	it("posts the login form and shows the server's error message as an alert when the login fails", async () => {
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
		await renderAt(Account, { url: "/account" });

		await userEvent.click(screen.getByRole("button", { name: "Log in" }));
		await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
		await userEvent.type(screen.getByLabelText("Password"), "wrong-pass");
		await userEvent.click(screen.getByRole("button", { name: "Login" }));

		expect(await screen.findByText("Invalid credentials")).toBeVisible();
		expect(body).toMatchObject({ email: "a@example.com", password: "wrong-pass" });
		// Still a visitor: no mode was set, the choices are back after Back
		expect(await getMode()).toBeUndefined();
		await userEvent.click(screen.getByRole("button", { name: "Back" }));
		expect(screen.getByRole("button", { name: "Log in" })).toBeVisible();
	});

	it("after a successful login the form closes, the user is welcomed and the account mode is set", async () => {
		server.use(
			http.post("*/api/auth/sign-in/email", () =>
				HttpResponse.json({ user: { id: "u1", name: "Ann", email: "a@example.com" }, token: "t" })
			)
		);
		await startLocal();
		await renderAt(Account, { url: "/account" });

		await userEvent.click(screen.getByRole("button", { name: "Log in" }));
		await userEvent.type(screen.getByLabelText("Email"), "a@example.com");
		await userEvent.type(screen.getByLabelText("Password"), "secret-pass-1");
		await userEvent.click(screen.getByRole("button", { name: "Login" }));

		expect(await screen.findByRole("heading", { name: "Welcome, Ann" })).toBeVisible();
		expect(await getMode()).toBe("account");
	});
});
