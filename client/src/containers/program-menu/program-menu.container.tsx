import { call } from "@/api/call";
import { errorMessage, useAlert } from "@/contexts/alert";
import { useAuth } from "@/contexts/auth";
import { useModal } from "@/contexts/modal";
import { useProgram } from "@/data/programs";
import type { SavedProgram } from "@/data/programs";
import { useMutation } from "@tanstack/react-query";
import { endpoints } from "@workout-optimizer/shared";
import { useParams } from "react-router";

import Spinner from "@/components/spinner";
import NotFound from "@/containers/not-found";

import ProgramMenu from "./program-menu";
import { useModifyProgram } from "./use-modify-program";

const ProgramMenuContainer = ({ programId }: { programId: string }) => {
	const program = useProgram(programId);
	const modify = useModifyProgram();
	const { openModal } = useModal();
	const { user } = useAuth();
	const { showAlert } = useAlert();

	// Publishing sends a copy of the program to the public library (it needs a session)
	const publication = useMutation({
		mutationFn: ({ id: _id, ...data }: SavedProgram) =>
			call(endpoints.publishToLibrary, { body: data }),
		onError: (error) => showAlert(errorMessage(error)),
	});

	if (program === undefined) return <Spinner />;
	// An id that isn't a saved program (a stale link, cleared storage)
	if (program === null) return <NotFound />;
	return (
		<ProgramMenu
			// Keyed on the id so the name and description inputs start over for another program
			key={programId}
			program={program}
			modify={modify}
			openModal={openModal}
			canPublish={!!user}
			publish={() => publication.mutate(program)}
			isPublishing={publication.isPending}
			isPublished={publication.isSuccess}
		/>
	);
};

// The route element: takes the program id from the URL
const ProgramMenuRoute = () => {
	const { programId } = useParams();
	return <ProgramMenuContainer programId={programId ?? ""} />;
};

export default ProgramMenuRoute;
