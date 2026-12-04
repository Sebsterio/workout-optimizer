// M4 step 10 (#96): the read hooks are useLiveQuery wrappers, so they follow writes. Two of them are checked here with
// renderHook (the rest wrap the same kind of query and are covered through their query functions).
//
// Contract these tests fix:
//   @/data/programs.ts  usePrograms(): SavedProgram[] | undefined   (undefined until the first result)
//   @/data/meta.ts      usePendingCount(): number | undefined        (the outbox size)
import { usePendingCount } from "@/data/meta.ts";
import { ensureStarter, saveProgram, setCurrentProgram, usePrograms } from "@/data/programs.ts";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ID_A, programData } from "../support/builders.ts";
import { freshDatabasePerTest } from "../support/fresh-db.ts";

freshDatabasePerTest();
afterEach(cleanup);

describe("usePrograms", () => {
	it("gives the saved programs, current first, and follows later writes", async () => {
		await ensureStarter();
		const { result } = renderHook(() => usePrograms());
		await waitFor(() => expect(result.current?.map((p) => p.name)).toEqual(["Standard program"]));

		await saveProgram(ID_A, programData("Alpha"));
		await waitFor(() =>
			expect(result.current?.map((p) => p.name)).toEqual(["Standard program", "Alpha"])
		);

		await setCurrentProgram(ID_A);
		await waitFor(() =>
			expect(result.current?.map((p) => p.name)).toEqual(["Alpha", "Standard program"])
		);
	});
});

describe("usePendingCount", () => {
	it("follows the outbox size", async () => {
		const { result } = renderHook(() => usePendingCount());
		await waitFor(() => expect(result.current).toBe(0));
		await saveProgram(ID_A, programData("Alpha"));
		await waitFor(() => expect(result.current).toBe(1));
	});
});
