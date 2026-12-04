import { newLocalId } from "@/data/ids";
import type { Field } from "@/data/program-fields";

export type Level = Field["levels"][number];
export type Param = Field["params"][number];
/** The row an input belongs to: a data-index attribute (a string), or a number. */
type Index = string | number | undefined;
/** What an input holds: text, a number or a checkbox. */
export type InputValue = string | number | boolean;

// What the sync accepts for a field (shared/src/sync.ts); a field over these would be rejected for good.
export const LIMITS = {
	name: 50,
	description: 1000,
	label: 30,
	levels: 6,
	params: 4,
	intensity: 10,
	rest: 14,
};

export const isUnique = <T extends object>(val: unknown, arr: T[], propName: keyof T) =>
	arr.every((item) => item[propName] !== val);

export const getUniqueLabel = (arr: { label: string }[]) => {
	let newLabel = "new";
	let i = 1;
	while (!isUnique(newLabel, arr, "label")) {
		newLabel = "new-" + i;
		i++;
	}
	return newLabel;
};

export const getValueFromInput = (type: string, checked: boolean, value: string): InputValue =>
	type === "checkbox"
		? checked
		: type === "number"
			? Number.isFinite(Number(value))
				? Number(value)
				: 0
			: value;

export const isInputValid = (name: string, val: InputValue, arr: { label: string }[]) => {
	if (name === "label") {
		if (!isUnique(val, arr, "label")) {
			alert("Labels must be unique");
			return false;
		}
		if (val === "done") {
			alert('"Done" is a reserved keyword');
			return false;
		}
	}
	return true;
};

// Level values are whole numbers in a range
export const clampLevelValue = (name: string, value: InputValue): InputValue => {
	const max = name === "intensity" ? LIMITS.intensity : name === "rest" ? LIMITS.rest : null;
	return max === null ? value : Math.min(max, Math.max(0, Math.round(Number(value))));
};

export const getUpdatedArray = <T extends object>(
	arr: T[],
	index: Index,
	name: string,
	val: InputValue
): T[] =>
	// The name is one of the item's own props (an input's name), so the item keeps its shape.
	arr.map((item, i) => (i === Number(index) ? ({ ...item, [name]: val } as T) : item));

export const getSplicedArray = <T>(arr: T[], index: Index, count = 1): T[] => {
	const newArr = [...arr];
	newArr.splice(Number(index), count);
	return newArr;
};

// A new param goes before the "done" checkbox, which stays last
export const getInjectedArray = <T extends { label: string }>(arr: T[], newEl: T): T[] =>
	arr.at(-1)?.label === "done" ? [...arr.slice(0, -1), newEl, arr.at(-1)!] : [...arr, newEl];

export const newLevel = (levels: Level[]): Level => ({
	id: newLocalId(),
	label: getUniqueLabel(levels),
	intensity: 1,
	rest: 1,
});

export const newParam = (params: Param[]): Param => ({
	id: newLocalId(),
	label: getUniqueLabel(params),
	type: "number",
	default: 1,
});

// The default follows the type: a number or a ticked box
export const withType = (param: Param, type: Param["type"]): Param => ({
	...param,
	type,
	default: type === "checkbox" ? false : typeof param.default === "number" ? param.default : 1,
});

// The first thing wrong with a field that the sync would refuse, or null
export function validateField({
	name,
	description,
	levels,
	params,
}: {
	name: string;
	description: string;
	levels: Level[];
	params: Param[];
}) {
	const tooLong = (text: string) => text.trim().length < 1 || text.trim().length > LIMITS.label;
	if (!name.trim() || name.trim().length > LIMITS.name)
		return `The field name must be 1 to ${LIMITS.name} characters.`;
	if (description.length > LIMITS.description)
		return `The description can be up to ${LIMITS.description} characters.`;
	if ([...levels, ...params].some((item) => tooLong(item.label)))
		return `Every level and parameter needs a label of 1 to ${LIMITS.label} characters.`;
	return null;
}
