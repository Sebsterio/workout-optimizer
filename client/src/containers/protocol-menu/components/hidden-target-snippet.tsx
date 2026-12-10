import type { Target } from "@/data/protocol-targets";

import { Button, Col, Icon, Row, Snippet } from "@/components";

import { getTargetIcon } from "@/assets/icons/target-icons";

interface HiddenTargetSnippetProps {
	target: Target;
	onShow: () => void;
}

// A hidden target in the editor's Hidden section: Show returns it to the end of the list with its history (P-20, P-22)
export const HiddenTargetSnippet = ({ target, onShow }: HiddenTargetSnippetProps) => (
	<Snippet>
		<Col firstChildDominant>
			{target.icon && <Icon {...getTargetIcon(target.icon)} />}
			<Row center>{target.name}</Row>
		</Col>

		<Col>
			<Button handler={onShow} text="Show" />
		</Col>
	</Snippet>
);
