import type { Target } from "@/data/protocol-targets";

import { Button, Col, Icon, Row, Snippet } from "@/components";

import { getTargetIcon } from "@/assets/icons/target-icons";

interface ProtocolTargetSnippetProps {
	target: Target;
	canDuplicate?: boolean;
	onEdit: () => void;
	onDuplicate: () => void;
	onDelete: () => void;
	onMove: (direction: "up" | "down") => void;
}

export const ProtocolTargetSnippet = ({
	target,
	canDuplicate = true,
	onEdit,
	onDuplicate,
	onDelete,
	onMove,
}: ProtocolTargetSnippetProps) => {
	const { name, icon } = target;

	return (
		<Snippet>
			<Col firstChildDominant>
				{icon && <Icon {...getTargetIcon(icon)} />}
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
