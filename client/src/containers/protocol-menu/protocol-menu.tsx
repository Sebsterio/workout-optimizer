import { useAlert } from "@/contexts/alert";
import type { ModalData, ModalMode } from "@/contexts/modal";
import { MAX_TARGETS, deleteTarget, duplicateTarget, moveTarget } from "@/data/protocol-targets";
import type { SavedProtocol } from "@/data/protocols";
import type { ProtocolData } from "@workout-optimizer/shared";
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
import { PRIVATE_PROTOCOLS_PATH } from "@/routes/paths";

import { ProtocolTargetSnippet } from "./components";

// What the sync accepts (shared/src/sync.ts); a protocol over these would be rejected for good.
const MAX_NAME = 100;
const MAX_DESCRIPTION = 2000;

interface ProtocolMenuProps {
	protocol: SavedProtocol;
	modify: (protocol: SavedProtocol, changes: Partial<ProtocolData>) => void;
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
	canPublish: boolean;
	publish: () => void;
	isPublishing: boolean;
	isPublished: boolean;
}

const ProtocolMenu = ({
	protocol,
	modify,
	openModal,
	canPublish,
	publish,
	isPublishing,
	isPublished,
}: ProtocolMenuProps) => {
	const navigate = useNavigate();
	const { showAlert } = useAlert();
	const { name, description, targets } = protocol;

	const [newName, setNewName] = useState(name);
	const [newDesc, setNewDesc] = useState(description);

	const handleSubmit = () => {
		if (!newName.trim() || newName.trim().length > MAX_NAME)
			return showAlert(`The protocol name must be 1 to ${MAX_NAME} characters.`);
		if (newDesc.length > MAX_DESCRIPTION)
			return showAlert(`The description can be up to ${MAX_DESCRIPTION} characters.`);
		modify(protocol, { name: newName, description: newDesc });
	};

	const handleReset = () => {
		setNewName(name);
		setNewDesc(description);
	};

	// With no in-app history to go back to (a deep link or reload), go to the protocols list
	const goBack = () =>
		window.history.state?.idx > 0 ? navigate(-1) : navigate(PRIVATE_PROTOCOLS_PATH);

	const menuHeader = <Heading>Edit Protocol</Heading>;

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
							label="Protocol Name:"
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

					<Separator text="Targets" />

					{targets.map((target) => (
						<ProtocolTargetSnippet
							key={target.id}
							target={target}
							canDuplicate={targets.length < MAX_TARGETS}
							onDelete={() => modify(protocol, { targets: deleteTarget(targets, target.id) })}
							onDuplicate={() => modify(protocol, { targets: duplicateTarget(targets, target.id) })}
							onMove={(direction) =>
								modify(protocol, { targets: moveTarget(targets, target.id, direction) })
							}
							onEdit={() =>
								openModal({ mode: "protocol-target", data: { protocolId: protocol.id, target } })
							}
						/>
					))}
				</Stack>
			</Menu>
		</Page>
	);
};

export default ProtocolMenu;
