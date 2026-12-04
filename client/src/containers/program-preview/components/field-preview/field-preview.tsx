import type { Field } from "@/data/program-fields";

import { Heading, Row, Snippet, Stack, Table } from "@/components";

export const FieldPreview = ({ field }: { field: Field }) => {
	const { levels, params, name } = field;

	return (
		<Snippet>
			<Stack>
				<Heading small text={name} />

				<Row center>
					<Table
						headCells={["Label", "Type", "Default"]}
						bodyRows={params.map((param) => {
							const { label, type, default: defaultValue } = param;
							if (label === "done") return null;
							return [label, type, defaultValue === undefined ? "" : String(defaultValue)];
						})}
					/>
				</Row>

				<Row center>
					<Table
						headCells={["Label", "Intensity", "Recovery"]}
						bodyRows={levels.map((level) => {
							const { label, intensity, rest } = level;
							return [label, intensity, rest];
						})}
					/>
				</Row>
			</Stack>
		</Snippet>
	);
};
