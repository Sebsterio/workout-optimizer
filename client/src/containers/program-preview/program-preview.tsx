import type { PublicProgram } from "@workout-optimizer/shared";

import { Button, Heading, Menu, Row, Separator, Stack, Text } from "@/components";

import { FieldPreview } from "./components";

interface ProgramPreviewProps {
	program: PublicProgram;
	isSaved: boolean;
	isActivated: boolean;
	save: () => void;
	activate: () => void;
	closeModal: () => void;
	goToPrograms: () => void;
}

const ProgramPreview = ({
	// parent
	program,
	// state
	isSaved,
	isActivated,
	save,
	activate,
	closeModal,
	goToPrograms,
}: ProgramPreviewProps) => {
	const { name, description, fields, author, publishedAt } = program;

	const handleSave = () => {
		save();
		closeModal();
	};
	const handleActivate = () => {
		activate();
		closeModal();
		goToPrograms();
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
		<Menu header={menuHeader} footer={menuFooter} contentLabel="Program details">
			<Stack>
				<Text size="small" secondary>
					By {author}, published {new Date(publishedAt).toDateString()}
				</Text>
				<Text>{description}</Text>

				<Separator text="Fields" />

				{fields.map((field) => (
					<FieldPreview field={field} key={field.id} />
				))}
			</Stack>
		</Menu>
	);
};

export default ProgramPreview;
