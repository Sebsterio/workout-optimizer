import { Input, Row } from "@/components";

// One input per param of the field: a number, or a checkbox. An entry has one value per param.
export const DetailsSection = ({ field, isFuture, values, setValues }) => {
	const update = (param, value, { checked }) => {
		const newValue = param.type === "checkbox" ? checked : Number(value) || 0;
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
