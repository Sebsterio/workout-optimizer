import { useReport } from "@/contexts/alert";
import { useModal } from "@/contexts/modal";
import {
	saveLibraryProgram,
	setCurrentProgram,
	useCurrentProgram,
	useProgram,
} from "@/data/programs";
import type { PublicProgram } from "@workout-optimizer/shared";
import { useNavigate } from "react-router";

import { PRIVATE_PROGRAMS_PATH } from "@/routes/paths";

import ProgramPreview from "./program-preview";

// A library program in the modal. "Saved" means a program with the library copy's id exists; saving makes it the
// user's own, and from then on it is edited in place.
const ProgramPreviewContainer = ({ program }: { program: PublicProgram }) => {
	const { closeModal } = useModal();
	const report = useReport();
	const navigate = useNavigate();
	const current = useCurrentProgram();
	const saved = useProgram(program.id);

	const save = () => report(() => saveLibraryProgram(program));

	const activate = () =>
		report(async () => {
			if (!saved) await saveLibraryProgram(program);
			await setCurrentProgram(program.id);
		});

	return (
		<ProgramPreview
			program={program}
			isSaved={!!saved}
			isActivated={current?.id === program.id}
			save={save}
			activate={activate}
			closeModal={closeModal}
			goToPrograms={() => navigate(PRIVATE_PROGRAMS_PATH, { replace: true })}
		/>
	);
};

export default ProgramPreviewContainer;
