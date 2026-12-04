import { newLocalId } from "@/data/ids";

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

export const isUnique = (val, arr, propName) => arr.every((item) => item[propName] !== val);

export const getUniqueLabel = (arr) => {
	let newLabel = "new";
	let i = 1;
	while (!isUnique(newLabel, arr, "label")) {
		newLabel = "new-" + i;
		i++;
	}
	return newLabel;
};

export const getValueFromInput = (type, checked, value) =>
	type === "checkbox"
		? checked
		: type === "number"
			? Number.isFinite(Number(value))
				? Number(value)
				: 0
			: value;

export const isInputValid = (name, val, arr) => {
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
export const clampLevelValue = (name, value) => {
	const max = name === "intensity" ? LIMITS.intensity : name === "rest" ? LIMITS.rest : null;
	return max === null ? value : Math.min(max, Math.max(0, Math.round(value)));
};

export const getUpdatedArray = (arr, index, name, val) =>
	arr.map((item, i) => (i === Number(index) ? { ...item, [name]: val } : item));

export const getSplicedArray = (arr, index, count = 1) => {
	const newArr = [...arr];
	newArr.splice(Number(index), count);
	return newArr;
};

// A new param goes before the "done" checkbox, which stays last
export const getInjectedArray = (arr, newEl) =>
	arr.at(-1)?.label === "done" ? [...arr.slice(0, -1), newEl, arr.at(-1)] : [...arr, newEl];

export const newLevel = (levels) => ({
	id: newLocalId(),
	label: getUniqueLabel(levels),
	intensity: 1,
	rest: 1,
});

export const newParam = (params) => ({
	id: newLocalId(),
	label: getUniqueLabel(params),
	type: "number",
	default: 1,
});

// The default follows the type: a number or a ticked box
export const withType = (param, type) => ({
	...param,
	type,
	default: type === "checkbox" ? false : typeof param.default === "number" ? param.default : 1,
});

// The first thing wrong with a field that the sync would refuse, or null
export function validateField({ name, description, levels, params }) {
	const tooLong = (text) => text.trim().length < 1 || text.trim().length > LIMITS.label;
	if (!name.trim() || name.trim().length > LIMITS.name)
		return `The field name must be 1 to ${LIMITS.name} characters.`;
	if (description.length > LIMITS.description)
		return `The description can be up to ${LIMITS.description} characters.`;
	if ([...levels, ...params].some((item) => tooLong(item.label)))
		return `Every level and parameter needs a label of 1 to ${LIMITS.label} characters.`;
	return null;
}
