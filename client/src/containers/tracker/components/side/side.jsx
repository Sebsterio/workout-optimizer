import { Column, MiniSpinner, TrackerField } from "../index";

const Side = ({ program }) => {
	const fields = program?.fields ?? [];
	return (
		<Column
			isSide
			head={[<MiniSpinner />]}
			body={fields.map((field) => (
				<TrackerField key={field.id} programId={program.id} field={field} />
			))}
		/>
	);
};

export default Side;
