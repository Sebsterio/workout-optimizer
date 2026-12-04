import { useState } from "react";
import { useLocation, useNavigate } from "react-router";

import {
	Button,
	Heading,
	Menu,
	Page,
	Row,
	Separator,
	Stack,
	TextArea,
	TextInput,
} from "@/components";
import { PRIVATE_PROGRAMS_PATH } from "@/routes/paths";

import { ProgramFieldSnippet } from "./components";

const ProgramMenu = ({ program, modify, publish, openModal }) => {
	const navigate = useNavigate();
	const location = useLocation();
	const { name, description, fields, isPublishing, isPublished, isPublic } = program;

	const [newName, setNewName] = useState(name);
	const [newDesc, setNewDesc] = useState(description);

	const handleSubmit = () => {
		const newProps = {};
		if (newName !== name) newProps.name = newName;
		if (newDesc !== description) newProps.description = newDesc;

		// If modifying public program, ensure name change
		if (isPublic && newName === name) {
			newProps.name = newName + " (custom)";
			setNewName(newProps.name);
		}
		modify({ program, replaceProps: newProps });
	};

	const handleReset = () => {
		setNewName(name);
		setNewDesc(description);
	};

	// With no in-app history to go back to (a deep link or reload), go to the programs list
	const goBack = () =>
		location.key === "default" ? navigate(PRIVATE_PROGRAMS_PATH) : navigate(-1);

	const menuHeader = <Heading>Edit Program</Heading>;

	const menuFooter = (
		<Row>
			<Button
				text={isPublishing ? "Publishing" : isPublished ? "Published" : "Publish"}
				handler={() => publish(program)}
				disabled={isPublishing || isPublished || isPublic}
			/>
			<Button text="Done" handler={goBack} />
		</Row>
	);

	return (
		<Page>
			<Menu header={menuHeader} footer={menuFooter}>
				<Stack>
					<Row>
						<TextInput
							name="name"
							label="Program Name:"
							value={newName || ""}
							handler={setNewName}
						/>
					</Row>

					<Row>
						<TextArea
							name="description"
							label="Description:"
							value={newDesc || ""}
							handler={setNewDesc}
						/>
					</Row>

					<Row>
						<Button
							text="Cancel"
							handler={handleReset}
							disabled={newName === name && newDesc === description}
						/>
						<Button
							text="Save"
							handler={handleSubmit}
							disabled={newName === name && newDesc === description}
						/>
					</Row>

					<Separator text="Fields" />

					{fields.map((field) => (
						<ProgramFieldSnippet
							key={field.name}
							program={program}
							field={field}
							modifyProgram={modify}
							openModal={openModal}
						/>
					))}
				</Stack>
			</Menu>
		</Page>
	);
};

export default ProgramMenu;
