import { useNavigate } from "react-router";

import { Button, Heading, Menu, Row, Separator, Stack, Text } from "@/components";
import { PRIVATE_PROGRAMS_PATH } from "@/routes/paths";

import { FieldPreview } from "./components";

const ProgramPreview = ({
	// parent
	program,
	// state
	isSaved,
	isActivated,
	// dispatch
	save,
	activate,
	closeModal,
}) => {
	const navigate = useNavigate();
	const { name, description, fields, dateModified } = program;

	const handleSave = () => {
		save();
		closeModal();
	};
	const handleActivate = () => {
		activate();
		closeModal();
		navigate(PRIVATE_PROGRAMS_PATH, { replace: true });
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
					Last updated: {new Date(dateModified).toDateString()}
				</Text>
				<Text>{description}</Text>

				<Separator text="Fields" />

				{fields.map((field, i) => (
					<FieldPreview field={field} key={i} />
				))}
			</Stack>
		</Menu>
	);
};

export default ProgramPreview;
