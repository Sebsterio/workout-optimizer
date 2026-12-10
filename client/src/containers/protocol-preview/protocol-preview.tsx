import type { PublicProtocol } from "@workout-optimizer/shared";

import { Button, Heading, Menu, Row, Separator, Stack, Text } from "@/components";

import { TargetPreview } from "./components";

interface ProtocolPreviewProps {
	protocol: PublicProtocol;
	isSaved: boolean;
	isActivated: boolean;
	save: () => void;
	activate: () => void;
	closeModal: () => void;
	goToProtocols: () => void;
}

const ProtocolPreview = ({
	// parent
	protocol,
	// state
	isSaved,
	isActivated,
	save,
	activate,
	closeModal,
	goToProtocols,
}: ProtocolPreviewProps) => {
	const { name, description, targets, author, publishedAt } = protocol;

	const handleSave = () => {
		save();
		closeModal();
	};
	const handleActivate = () => {
		activate();
		closeModal();
		goToProtocols();
	};

	const menuHeader = <Heading small text={name}></Heading>;

	const menuFooter = (
		<Row>
			<Button text="Back" handler={closeModal} />
			<Button
				text={isSaved ? "Saved" : "Save"}
				handler={handleSave}
				disabled={isSaved || isActivated}
			/>
			<Button
				text={isActivated ? "Activated" : "Activate"}
				handler={handleActivate}
				disabled={isActivated}
			/>
		</Row>
	);

	return (
		<Menu header={menuHeader} footer={menuFooter} contentLabel="Protocol details">
			<Stack>
				<Text size="small" secondary>
					By {author}, published {new Date(publishedAt).toDateString()}
				</Text>
				<Text>{description}</Text>

				<Separator text="Targets" />

				{targets.map((target) => (
					<TargetPreview target={target} key={target.id} />
				))}
			</Stack>
		</Menu>
	);
};

export default ProtocolPreview;
