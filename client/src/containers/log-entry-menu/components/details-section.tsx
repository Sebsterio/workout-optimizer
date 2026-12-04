import type { Field } from "@/data/program-fields";

import { Input, Row } from "@/components";
import type { InputProps } from "@/components/input/input";

type InputTarget = Parameters<InputProps["handler"]>[1];

// Only finite numbers are saved ("1e999" is Infinity, which can't be stored or synced)
const finiteNumber = (value: string) => (Number.isFinite(Number(value)) ? Number(value) : 0);

// One input per param of the field: a number, or a checkbox. An entry has one value per param.
type Param = Field["params"][number];

interface DetailsSectionProps {
	field: Field;
	isFuture: boolean;
	/** One value per param, by param id. */
	values: Record<string, number | boolean>;
	setValues: (values: Record<string, number | boolean>) => void;
}

export const DetailsSection = ({ field, isFuture, values, setValues }: DetailsSectionProps) => {
	const update = (param: Param, value: string, target: InputTarget) => {
		const checked = target instanceof HTMLInputElement && target.checked;
		const newValue = param.type === "checkbox" ? checked : finiteNumber(value);
		setValues({ ...values, [param.id]: newValue });
	};

	return (
		<Row center>
			{field.params.map((param) => (
				<Input
					key={param.id}
					type={param.type}
					name={param.label}
					label={param.label}
					column
					narrow
					checked={param.type === "checkbox" ? !!values[param.id] : undefined}
					value={values[param.id]}
					disabled={param.label === "done" && isFuture}
					handler={(value, target) => update(param, value, target)}
				/>
			))}
		</Row>
	);
};

export default DetailsSection;
