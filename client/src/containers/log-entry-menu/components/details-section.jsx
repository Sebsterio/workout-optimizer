import { Input, Row } from "@/components";

// Only finite numbers are saved ("1e999" is Infinity, which can't be stored or synced)
const finiteNumber = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

// One input per param of the field: a number, or a checkbox. An entry has one value per param.
export const DetailsSection = ({ field, isFuture, values, setValues }) => {
	const update = (param, value, { checked }) => {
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
