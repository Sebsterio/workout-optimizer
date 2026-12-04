import { useAlert } from "@/contexts/alert";
import type { ModalData, ModalMode } from "@/contexts/modal";
import { MAX_FIELDS, deleteField, duplicateField, moveField } from "@/data/program-fields";
import type { SavedProgram } from "@/data/programs";
import type { ProgramData } from "@workout-optimizer/shared";
import { useState } from "react";
import { useNavigate } from "react-router";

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

// What the sync accepts (shared/src/sync.ts); a program over these would be rejected for good.
const MAX_NAME = 100;
const MAX_DESCRIPTION = 2000;

interface ProgramMenuProps {
	program: SavedProgram;
	modify: (program: SavedProgram, changes: Partial<ProgramData>) => void;
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
	canPublish: boolean;
	publish: () => void;
	isPublishing: boolean;
	isPublished: boolean;
}

const ProgramMenu = ({
	program,
	modify,
	openModal,
	canPublish,
	publish,
	isPublishing,
	isPublished,
}: ProgramMenuProps) => {
	const navigate = useNavigate();
	const { showAlert } = useAlert();
	const { name, description, fields } = program;

	const [newName, setNewName] = useState(name);
	const [newDesc, setNewDesc] = useState(description);

	const handleSubmit = () => {
		if (!newName.trim() || newName.trim().length > MAX_NAME)
			return showAlert(`The program name must be 1 to ${MAX_NAME} characters.`);
		if (newDesc.length > MAX_DESCRIPTION)
			return showAlert(`The description can be up to ${MAX_DESCRIPTION} characters.`);
		modify(program, { name: newName, description: newDesc });
	};

	const handleReset = () => {
		setNewName(name);
		setNewDesc(description);
	};

	// With no in-app history to go back to (a deep link or reload), go to the programs list
	const goBack = () =>
		window.history.state?.idx > 0 ? navigate(-1) : navigate(PRIVATE_PROGRAMS_PATH);

	const menuHeader = <Heading>Edit Program</Heading>;

	const menuFooter = (
		<Row>
			{canPublish && (
				<Button
					text={isPublishing ? "Publishing" : isPublished ? "Published" : "Publish"}
					handler={publish}
					disabled={isPublishing || isPublished}
				/>
			)}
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
							key={field.id}
							field={field}
							canDuplicate={fields.length < MAX_FIELDS}
							onDelete={() => modify(program, { fields: deleteField(fields, field.id) })}
							onDuplicate={() => modify(program, { fields: duplicateField(fields, field.id) })}
							onMove={(direction) =>
								modify(program, { fields: moveField(fields, field.id, direction) })
							}
							onEdit={() =>
								openModal({ mode: "program-field", data: { programId: program.id, field } })
							}
						/>
					))}
				</Stack>
			</Menu>
		</Page>
	);
};

export default ProgramMenu;
