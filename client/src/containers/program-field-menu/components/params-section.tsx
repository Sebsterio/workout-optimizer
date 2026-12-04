import type { MouseEvent } from "react";

import { Button, Input, Row, Stack, Table } from "@/components";
import type { InputProps } from "@/components/input/input";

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
import type { Param } from "../program-field-menu.utils";

interface ParamsSectionProps {
	params: Param[];
	setParams: (params: Param[]) => void;
}

export const ParamsSection = ({ params, setParams }: ParamsSectionProps) => {
	// Add a new param before the "done" checkbox
	const addParam = (e: MouseEvent) => {
		e.preventDefault();
		setParams(getInjectedArray(params, newParam(params)));
	};

	// Remove params item with corresponding index
	const removeParam = (e: MouseEvent) => {
		e.preventDefault();
		// The click lands on the "-" button, which carries the data-index
		const index = (e.target as HTMLElement).dataset.index;
		setParams(getSplicedArray(params, index));
	};

	// Modify param prop value if valid
	const updateParam: InputProps["handler"] = (value, target) => {
		const { name, type, dataset } = target;
		const checked = target instanceof HTMLInputElement && target.checked;
		const { index } = dataset;
		const newValue = getValueFromInput(type, checked, value);
		if (name === "type")
			return setParams(
				params.map((p, i) => (i === Number(index) ? withType(p, newValue as Param["type"]) : p))
			);
		if (isInputValid(name, newValue, params))
			setParams(getUpdatedArray(params, index, name, newValue));
	};

	// ---------------------- Render -----------------------

	const ParamInput = (
		name: string,
		type: string,
		value: string | number | boolean,
		i: number,
		options?: [string, string][]
	) => (
		<Input
			type={type}
			name={name}
			value={value}
			checked={type === "checkbox" ? !!value : undefined}
			min={0}
			data={["index", i]}
			handler={updateParam}
			options={options}
		/>
	);

	const getTableRow = (param: Param, i: number) => {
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
