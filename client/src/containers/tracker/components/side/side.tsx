import type { SavedProgram } from "@/data/programs";

import { Column, MiniSpinner, TrackerField } from "../index";

const Side = ({ program }: { program: SavedProgram | null | undefined }) => {
	return (
		<Column
			isSide
			head={[<MiniSpinner />]}
			body={
				program
					? program.fields.map((field) => (
							<TrackerField key={field.id} programId={program.id} field={field} />
						))
					: []
			}
		/>
	);
};

export default Side;
