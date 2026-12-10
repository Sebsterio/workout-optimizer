import { useReport } from "@/contexts/alert";
import { useModal } from "@/contexts/modal";
import {
	saveLibraryProtocol,
	setCurrentProtocol,
	useCurrentProtocol,
	useProtocol,
} from "@/data/protocols";
import type { PublicProtocol } from "@workout-optimizer/shared";
import { useNavigate } from "react-router";

import { PRIVATE_PROTOCOLS_PATH } from "@/routes/paths";

import ProtocolPreview from "./protocol-preview";

// A library protocol in the modal. "Saved" means a protocol with the library copy's id exists; saving makes it the
// user's own, and from then on it is edited in place.
const ProtocolPreviewContainer = ({ protocol }: { protocol: PublicProtocol }) => {
	const { closeModal } = useModal();
	const report = useReport();
	const navigate = useNavigate();
	const current = useCurrentProtocol();
	const saved = useProtocol(protocol.id);

	const save = () => report(() => saveLibraryProtocol(protocol));

	const activate = () =>
		report(async () => {
			if (!saved) await saveLibraryProtocol(protocol);
			await setCurrentProtocol(protocol.id);
		});

	return (
		<ProtocolPreview
			protocol={protocol}
			isSaved={!!saved}
			isActivated={current?.id === protocol.id}
			save={save}
			activate={activate}
			closeModal={closeModal}
			goToProtocols={() => navigate(PRIVATE_PROTOCOLS_PATH, { replace: true })}
		/>
	);
};

export default ProtocolPreviewContainer;
