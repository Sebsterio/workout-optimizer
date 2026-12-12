// The target editor's metric ids at Save (#180, decided on #200): a type change gives the metric a new id (P-27), so the
// values stored under the old type count as a removed metric's (M-21).
import { describe, expect, it } from "vitest";

import {
	renewRetypedIds,
	withType,
} from "@/containers/protocol-target-menu/protocol-target-menu.utils";

const kg = { id: "m-kg", label: "kg", type: "number", default: 20 };
const reps = { id: "m-reps", label: "reps", type: "number", default: 10 };

describe("renewRetypedIds", () => {
	it("P-27: a metric whose type changed gets a new id; the rest of it is kept", () => {
		const [renewed, other] = renewRetypedIds([kg, reps], [withType(kg, "checkbox"), reps]);
		expect(renewed.id).not.toBe(kg.id);
		expect(renewed).toMatchObject({ label: "kg", type: "checkbox", default: false });
		expect(other).toBe(reps);
	});

	it("P-27: a metric switched to another type and back before Save keeps its id", () => {
		const back = withType(withType(kg, "checkbox"), "number");
		expect(renewRetypedIds([kg], [back])[0].id).toBe(kg.id);
	});

	it("P-27: an edit other than the type keeps the id, and a new metric is left as it is", () => {
		const added = { id: "m-new", label: "sets", type: "number", default: 1 };
		const result = renewRetypedIds([kg], [{ ...kg, label: "lbs", default: 40 }, added]);
		expect(result.map((m) => m.id)).toEqual([kg.id, "m-new"]);
	});
});
