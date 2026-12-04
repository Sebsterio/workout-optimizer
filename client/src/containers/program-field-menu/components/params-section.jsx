import { Button, Input, Row, Stack, Table } from "@/components";

import {
	LIMITS,
	getInjectedArray,
	getSplicedArray,
	getUpdatedArray,
	getValueFromInput,
	isInputValid,
	newParam,
	withType,
} from "../program-field-menu.utils";

export const ParamsSection = ({ params, setParams }) => {
	// Add a new param before the "done" checkbox
	const addParam = (e) => {
		e.preventDefault();
		setParams(getInjectedArray(params, newParam(params)));
	};

	// Remove params item with corresponding index
	const removeParam = (e) => {
		e.preventDefault();
		const index = e.target.dataset.index;
		setParams(getSplicedArray(params, index));
	};

	// Modify param prop value if valid
	const updateParam = (value, { name, type, checked, dataset }) => {
		const { index } = dataset;
		const newValue = getValueFromInput(type, checked, value);
		if (name === "type")
			return setParams(params.map((p, i) => (i === Number(index) ? withType(p, newValue) : p)));
		if (isInputValid(name, newValue, params))
			setParams(getUpdatedArray(params, index, name, newValue));
	};

	// ---------------------- Render -----------------------

	const ParamInput = (name, type, value, i, options) => (
		<Input
			type={type}
			name={name}
			value={value}
			checked={type === "checkbox" ? !!value : undefined}
			min={0}
			data={["index", i]}
			handler={updateParam}
			options={options ? options : null}
		/>
	);

	const getTableRow = (param, i) => {
		const { label, type, default: defaultValue } = param;

		// Disable editing of 'done' param
		if (label === "done") return null;

		return [
			<Button text="-" handler={removeParam} data={["index", i]} />,
			ParamInput("label", "text", label, i),
			ParamInput("type", "select", type, i, [
				["number", "Number"],
				["checkbox", "Checkbox"],
			]),
			ParamInput("default", type, defaultValue ?? (type === "checkbox" ? false : 0), i),
		];
	};

	return (
		<Stack compact>
			<Row center>
				{!!params.length && (
					<Table
						emptyCornerCell
						headCells={["Label", "Type", "Default"]}
						bodyRows={params.map((param, i) => getTableRow(param, i))}
					/>
				)}
			</Row>
			<Row>
				<Button text="New parameter" handler={addParam} disabled={params.length >= LIMITS.params} />
			</Row>
		</Stack>
	);
};

export default ParamsSection;
