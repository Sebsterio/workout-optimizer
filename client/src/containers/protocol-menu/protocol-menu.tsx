import { useAlert } from "@/contexts/alert";
import type { ModalData, ModalMode } from "@/contexts/modal";
import {
	MAX_TARGETS,
	deleteTarget,
	duplicateTarget,
	hideTarget,
	moveTarget,
	newTarget,
	showTarget,
} from "@/data/protocol-targets";
import type { Target } from "@/data/protocol-targets";
import type { SavedProtocol, saveProtocol } from "@/data/protocols";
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
import { AskDialog } from "@/containers/modal/components";
import { PRIVATE_PROTOCOLS_PATH } from "@/routes/paths";
import { cleanInput } from "@/utils/text";

import { DEFAULT_ICON_KEY } from "@/assets/icons/target-icons";

import { HiddenTargetSnippet, ProtocolTargetSnippet } from "./components";

// What the sync accepts (shared/src/sync.ts); a protocol over these would be rejected for good.
const MAX_NAME = 100;
const MAX_DESCRIPTION = 2000;

interface ProtocolMenuProps {
	protocol: SavedProtocol;
	modify: (
		protocol: SavedProtocol,
		changes: Partial<ProtocolData>,
		options?: Parameters<typeof saveProtocol>[3]
	) => void;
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
	// The target whose Delete asks Hide, Archive or Delete (P-21), and whether the Hidden section is open (P-20)
	const [deleting, setDeleting] = useState<Target | null>(null);
	const [showHidden, setShowHidden] = useState(false);

	const visible = targets.filter((t) => !t.hidden);
	const hidden = targets.filter((t) => t.hidden);
	// Hidden targets count toward the limit (P-19)
	const full = targets.length >= MAX_TARGETS;

	const editTarget = (target: Target, isNew = false) =>
		openModal({ mode: "protocol-target", data: { protocolId: protocol.id, target, isNew } });

	// P-21: Hide keeps the target in place, hidden; Archive removes it and keeps its entries; Delete also deletes them,
	// except those of a target another saved protocol holds (the data layer checks)
	const removeTarget = (target: Target, how: "hide" | "archive" | "delete") => {
		setDeleting(null);
		if (how === "hide") return modify(protocol, { targets: hideTarget(targets, target.id) });
		const rest = deleteTarget(targets, target.id);
		if (how === "archive") return modify(protocol, { targets: rest });
		modify(protocol, { targets: rest }, { deleteEntriesOf: [target.id] });
	};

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
							handler={(text) => setNewName(cleanInput(text))}
						/>
					</Row>

					<Row>
						<TextArea
							name="description"
							label="Description:"
							value={newDesc || ""}
							handler={(text) => setNewDesc(cleanInput(text, { multiline: true }))}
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

					{visible.map((target) => (
						<ProtocolTargetSnippet
							key={target.id}
							target={target}
							canDuplicate={!full}
							onDelete={() => setDeleting(target)}
							onDuplicate={() => modify(protocol, { targets: duplicateTarget(targets, target.id) })}
							onMove={(direction) =>
								modify(protocol, { targets: moveTarget(targets, target.id, direction) })
							}
							onEdit={() => editTarget(target)}
						/>
					))}

					{/* A blank target at the end, saved only by its editor's Save (P-17); none past 30 (P-19) */}
					<Row center>
						<Button
							text="Add target"
							handler={() => editTarget(newTarget(DEFAULT_ICON_KEY), true)}
							disabled={full}
						/>
					</Row>

					{/* Hidden targets: a collapsed section, each with Show (P-20, P-22) */}
					{!!hidden.length && (
						<>
							<button
								type="button"
								className="button"
								aria-expanded={showHidden}
								onClick={() => setShowHidden(!showHidden)}
							>
								Hidden ({hidden.length})
							</button>
							{showHidden &&
								hidden.map((target) => (
									<HiddenTargetSnippet
										key={target.id}
										target={target}
										onShow={() => modify(protocol, { targets: showTarget(targets, target.id) })}
									/>
								))}
						</>
					)}
				</Stack>
			</Menu>

			{deleting && (
				<AskDialog
					title={`Delete ${deleting.name}?`}
					onCancel={() => setDeleting(null)}
					choices={[
						{ label: "Hide", onChoose: () => removeTarget(deleting, "hide") },
						{ label: "Archive", onChoose: () => removeTarget(deleting, "archive") },
						{ label: "Delete", onChoose: () => removeTarget(deleting, "delete") },
					]}
				>
					<p>Hide keeps it in the protocol, out of the tracker, with its entries.</p>
					<p>Archive removes it from the protocol and keeps its entries.</p>
					<p>
						Delete removes it and deletes its entries, except where another protocol still holds it.
					</p>
				</AskDialog>
			)}
		</Page>
	);
};

export default ProtocolMenu;
