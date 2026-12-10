import type { Target } from "@/data/protocol-targets";

import { Input, Row } from "@/components";
import type { InputProps } from "@/components/input/input";

type InputTarget = Parameters<InputProps["handler"]>[1];

// The sync accepts whole numbers from 0 to 999 (M-4, P-27)
const toValue = (value: string) => Math.min(999, Math.max(0, Math.round(Number(value)) || 0));

// One input per metric of the target: a number, or a checkbox. They edit the entry's first line.
type Metric = Target["metrics"][number];

interface DetailsSectionProps {
	target: Target;
	/** The inputs' states, by metric id; undefined is an empty number box. */
	values: Record<string, number | boolean | undefined>;
	setValues: (values: Record<string, number | boolean | undefined>) => void;
}

export const DetailsSection = ({ target, values, setValues }: DetailsSectionProps) => {
	const update = (metric: Metric, value: string, element: InputTarget) => {
		const checked = element instanceof HTMLInputElement && element.checked;
		const newValue = metric.type === "checkbox" ? checked : toValue(value);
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
					value={values[metric.id] ?? ""}
					handler={(value, element) => update(metric, value, element)}
				/>
			))}
		</Row>
	);
};

export default DetailsSection;
