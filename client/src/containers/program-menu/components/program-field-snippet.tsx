import type { Field } from "@/data/program-fields";

import { Button, Col, Icon, Row, Snippet } from "@/components";

import { getFieldIcon } from "@/assets/icons/field-icons";

interface ProgramFieldSnippetProps {
	field: Field;
	canDuplicate?: boolean;
	onEdit: () => void;
	onDuplicate: () => void;
	onDelete: () => void;
	onMove: (direction: "up" | "down") => void;
}

export const ProgramFieldSnippet = ({
	field,
	canDuplicate = true,
	onEdit,
	onDuplicate,
	onDelete,
	onMove,
}: ProgramFieldSnippetProps) => {
	const { name, icon } = field;

	return (
		<Snippet>
			<Col firstChildDominant>
				{icon && <Icon {...getFieldIcon(icon)} />}
				<Row center>{name}</Row>
			</Col>

			<Col>
				<Button handler={onDelete} text="Delete" />
				<Button handler={onDuplicate} text="Duplicate" disabled={!canDuplicate} />
			</Col>

			<Col>
				<Button text="Up" handler={() => onMove("up")}></Button>
				<Button text="Down" handler={() => onMove("down")}></Button>
			</Col>

			<Col>
				<Button handler={onEdit} text="Edit" />
			</Col>
		</Snippet>
	);
};
