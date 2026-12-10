import type { Target } from "@/data/protocol-targets";

import { Input, Row } from "@/components";
import type { InputProps } from "@/components/input/input";

type InputTarget = Parameters<InputProps["handler"]>[1];

// Only finite numbers are saved ("1e999" is Infinity, which can't be stored or synced)
const finiteNumber = (value: string) => (Number.isFinite(Number(value)) ? Number(value) : 0);

// One input per metric of the target: a number, or a checkbox. An entry has one value per metric.
type Metric = Target["metrics"][number];

interface DetailsSectionProps {
	target: Target;
	isFuture: boolean;
	/** One value per metric, by metric id. */
	values: Record<string, number | boolean>;
	setValues: (values: Record<string, number | boolean>) => void;
}

export const DetailsSection = ({ target, isFuture, values, setValues }: DetailsSectionProps) => {
	const update = (metric: Metric, value: string, element: InputTarget) => {
		const checked = element instanceof HTMLInputElement && element.checked;
		const newValue = metric.type === "checkbox" ? checked : finiteNumber(value);
		setValues({ ...values, [metric.id]: newValue });
	};

	return (
		<Row center>
			{target.metrics.map((metric) => (
				<Input
					key={metric.id}
					type={metric.type}
					name={metric.label}
					label={metric.label}
					column
					narrow
					checked={metric.type === "checkbox" ? !!values[metric.id] : undefined}
					value={values[metric.id]}
					disabled={metric.label === "done" && isFuture}
					handler={(value, element) => update(metric, value, element)}
				/>
			))}
		</Row>
	);
};

export default DetailsSection;
