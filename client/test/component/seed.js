// Database seeding helpers shared by the component tests (the database itself is fresh for every test, setup.js).
import { db } from "@/data/db.ts";
import { setMeta, setMode } from "@/data/meta.ts";
import { ensureStarter, saveProgram, setCurrentProgram } from "@/data/programs.ts";

// The app's first start: the starter program is saved (App does this at startup)
export const withStandardProgram = () => ensureStarter();

// The user chose "Use offline"
export const startLocal = async () => {
	await ensureStarter();
	await setMode("local");
};

// The user is signed in (pair with `renderApp(url, { user })`)
export const startAccount = async () => {
	await ensureStarter();
	await setMode("account");
	await setMeta("accountId", "u1"); // the device holds the account of `user`
};

export const user = { id: "u1", name: "Ann" };

// A program of the user's own, with the fields given
export const withProgram = async (id, data, { current = false } = {}) => {
	await saveProgram(id, { description: "", ...data });
	if (current) await setCurrentProgram(id);
};

export const field = (id, name, extra = {}) => ({
	id,
	name,
	icon: "arms",
	levels: [
		{ id: "l-light", label: "Light", intensity: 1, rest: 0 },
		{ id: "l-hard", label: "Hard", intensity: 3, rest: 2 },
	],
	params: [
		{ id: "p-sets", label: "sets", type: "number", default: 3 },
		{ id: "p-done", label: "done", type: "checkbox" },
	],
	...extra,
});

export const savedProgram = (id) => db.programs.get(id);
