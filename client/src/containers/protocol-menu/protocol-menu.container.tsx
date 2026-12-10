import { call } from "@/api/call";
import { errorMessage, useAlert } from "@/contexts/alert";
import { useAuth } from "@/contexts/auth";
import { useModal } from "@/contexts/modal";
import { useProtocol } from "@/data/protocols";
import type { SavedProtocol } from "@/data/protocols";
import { useMutation } from "@tanstack/react-query";
import { endpoints } from "@workout-optimizer/shared";
import { useParams } from "react-router";

import Spinner from "@/components/spinner";
import NotFound from "@/containers/not-found";

import ProtocolMenu from "./protocol-menu";
import { useModifyProtocol } from "./use-modify-protocol";

const ProtocolMenuContainer = ({ protocolId }: { protocolId: string }) => {
	const protocol = useProtocol(protocolId);
	const modify = useModifyProtocol();
	const { openModal } = useModal();
	const { user } = useAuth();
	const { showAlert } = useAlert();

	// Publishing sends a copy of the protocol to the public library (it needs a session). The server leaves out the
	// hidden targets (P-31); until M6 adds the checkbox, the publisher allows republishing (ADR 0032).
	const publication = useMutation({
		mutationFn: ({ id: _id, ...data }: SavedProtocol) =>
			call(endpoints.publishToLibrary, { body: { protocol: data, allowRepublish: true } }),
		onError: (error) => showAlert(errorMessage(error)),
	});

	if (protocol === undefined) return <Spinner />;
	// An id that isn't a saved protocol (a stale link, cleared storage)
	if (protocol === null) return <NotFound />;
	return (
		<ProtocolMenu
			// Keyed on the id so the name and description inputs start over for another protocol
			key={protocolId}
			protocol={protocol}
			modify={modify}
			openModal={openModal}
			canPublish={!!user}
			publish={() => publication.mutate(protocol)}
			isPublishing={publication.isPending}
			isPublished={publication.isSuccess}
		/>
	);
};

// The route element: takes the protocol id from the URL
const ProtocolMenuRoute = () => {
	const { protocolId } = useParams();
	return <ProtocolMenuContainer protocolId={protocolId ?? ""} />;
};

export default ProtocolMenuRoute;
