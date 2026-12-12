import { useAlert, useCommit } from "@/contexts/alert";
import type { ModalData, ModalMode } from "@/contexts/modal";
import type { ProtocolChanges } from "@/data/protocol-edits";
import { MAX_TARGETS, newTarget } from "@/data/protocol-targets";
import type { Target } from "@/data/protocol-targets";
import type { SavedProtocol } from "@/data/protocols";
import { useState } from "react";
import { useNavigate } from "react-router";

import {
	Button,
	Fieldset,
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
import NotFound from "@/containers/not-found";
import { PRIVATE_PROTOCOLS_PATH } from "@/routes/paths";
import { cleanInput } from "@/utils/text";

import { DEFAULT_ICON_KEY } from "@/assets/icons/target-icons";

import { HiddenTargetSnippet, ProtocolTargetSnippet } from "./components";

// What the sync accepts (shared/src/sync.ts); a protocol over these would be rejected for good.
const MAX_NAME = 100;
const MAX_DESCRIPTION = 2000;

interface ProtocolMenuProps {
	protocol: SavedProtocol;
	/** The protocol was deleted elsewhere; `protocol` is what it held before that. */
	isDeleted: boolean;
	/** Resolves to the protocol as saved. */
	updateProtocol: (changes: ProtocolChanges) => Promise<SavedProtocol>;
	hideTarget: (targetId: string) => Promise<void>;
	deleteTarget: (targetId: string, deleteData: boolean) => Promise<void>;
	duplicateTarget: (targetId: string) => void;
	moveTarget: (targetId: string, direction: "up" | "down") => void;
	showTarget: (targetId: string) => void;
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
	canPublish: boolean;
	publish: () => void;
	isPublishing: boolean;
	isPublished: boolean;
}

const ProtocolMenu = ({
	protocol,
	isDeleted,
	updateProtocol,
	hideTarget,
	deleteTarget,
	duplicateTarget,
	moveTarget,
	showTarget,
	openModal,
	canPublish,
	publish,
	isPublishing,
	isPublished,
}: ProtocolMenuProps) => {
	const navigate = useNavigate();
	const { showAlert } = useAlert();
	// Save and the delete dialog's choices: the editor is blocked until the write has committed
	const { isPending, commit } = useCommit();
	const { targets } = protocol;

	// The saved name and description: the live protocol's, except right after a Save. Then they're what it wrote (the
	// name is trimmed), until the live protocol follows
	const [live, setLive] = useState(protocol);
	const [saved, setSaved] = useState(protocol);
	if (live !== protocol) {
		setLive(protocol);
		setSaved(protocol);
	}
	// Only the fields the user edited; the others show the saved values, and Save leaves them alone
	const [draft, setDraft] = useState<ProtocolChanges>({});
	const name = draft.name ?? saved.name;
	const description = draft.description ?? saved.description;
	const isDirty = name !== saved.name || description !== saved.description;

	// The target whose Delete asks Hide, Archive or Delete (P-21), and whether the Hidden section is open (P-20)
	const [deleting, setDeleting] = useState<Target | null>(null);
	const [showHidden, setShowHidden] = useState(false);

	const visible = targets.filter((t) => !t.hidden);
	const hidden = targets.filter((t) => t.hidden);
	// Hidden targets count toward the limit (P-19)
	const full = targets.length >= MAX_TARGETS;

	const editTarget = (target: Target, isNew = false) =>
		openModal({ mode: "protocol-target", data: { protocolId: protocol.id, target, isNew } });

	// P-21: Hide keeps the target in place, hidden; Archive removes it and keeps its entries; Delete also deletes them
	const removeTarget = (target: Target, how: "hide" | "archive" | "delete") =>
		commit(async () => {
			if (how === "hide") await hideTarget(target.id);
			else await deleteTarget(target.id, how === "delete");
			setDeleting(null);
		});

	const handleSubmit = () => {
		if (!name.trim() || name.trim().length > MAX_NAME)
			return showAlert(`The protocol name must be 1 to ${MAX_NAME} characters.`);
		if (description.length > MAX_DESCRIPTION)
			return showAlert(`The description can be up to ${MAX_DESCRIPTION} characters.`);
		const changes: ProtocolChanges = {};
		if (name.trim() !== saved.name) changes.name = name;
		if (description !== saved.description) changes.description = description;
		commit(async () => {
			setSaved(await updateProtocol(changes));
			setDraft({});
		});
	};

	// Typing the saved value again leaves the field unedited
	const handleEdit = (field: keyof ProtocolChanges, text: string) => {
		const { [field]: _previous, ...others } = draft;
		setDraft(text === saved[field] ? others : { ...others, [field]: text });
	};

	// With no in-app history to go back to (a deep link or reload), go to the protocols list
	const goBack = () =>
		window.history.state?.idx > 0 ? navigate(-1) : navigate(PRIVATE_PROTOCOLS_PATH);

	// Deleted elsewhere, with nothing left here to lose
	if (isDeleted && !isDirty && !deleting) return <NotFound />;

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
			<Fieldset disabled={isPending}>
				<Menu header={menuHeader} footer={menuFooter}>
					<Stack>
						<Row>
							<TextInput
								name="name"
								label="Protocol Name:"
								value={name}
								handler={(text) => handleEdit("name", cleanInput(text))}
							/>
						</Row>

						<Row>
							<TextArea
								name="description"
								label="Description:"
								value={description}
								handler={(text) => handleEdit("description", cleanInput(text, { multiline: true }))}
							/>
						</Row>

						<Row>
							<Button text="Cancel" handler={() => setDraft({})} disabled={!isDirty} />
							<Button text="Save" handler={handleSubmit} disabled={!isDirty} />
						</Row>

						<Separator text="Targets" />

						{visible.map((target) => (
							<ProtocolTargetSnippet
								key={target.id}
								target={target}
								canDuplicate={!full}
								onDelete={() => setDeleting(target)}
								onDuplicate={() => duplicateTarget(target.id)}
								onMove={(direction) => moveTarget(target.id, direction)}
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
											onShow={() => showTarget(target.id)}
										/>
									))}
							</>
						)}
					</Stack>
				</Menu>
			</Fieldset>

			{deleting && (
				<AskDialog
					title={`Delete ${deleting.name}?`}
					onCancel={() => setDeleting(null)}
					isPending={isPending}
					choices={[
						{ label: "Hide", onChoose: () => removeTarget(deleting, "hide") },
						{ label: "Archive", onChoose: () => removeTarget(deleting, "archive") },
						{ label: "Delete", onChoose: () => removeTarget(deleting, "delete") },
					]}
				>
					<p>Hide keeps it in the protocol, out of the tracker, with its entries.</p>
					<p>Archive removes it from the protocol and keeps its entries.</p>
					<p>Delete removes it and deletes its entries.</p>
				</AskDialog>
			)}
		</Page>
	);
};

export default ProtocolMenu;
