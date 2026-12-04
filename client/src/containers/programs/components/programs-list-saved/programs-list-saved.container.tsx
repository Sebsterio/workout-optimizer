import { usePrograms } from "@/data/programs";
import type { SavedProgram } from "@/data/programs";

import ProgramsListSaved from "./programs-list-saved";

const ProgramsListSavedContainer = (props: { editProgram: (program: SavedProgram) => void }) => {
	const programs = usePrograms();
	if (!programs) return null;
	return <ProgramsListSaved {...props} programs={programs} />;
};

export default ProgramsListSavedContainer;
