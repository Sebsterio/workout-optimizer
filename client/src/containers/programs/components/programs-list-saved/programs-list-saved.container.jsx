import { usePrograms } from "@/data/programs";

import ProgramsListSaved from "./programs-list-saved";

const ProgramsListSavedContainer = (props) => {
	const programs = usePrograms();
	if (!programs) return null;
	return <ProgramsListSaved {...props} programs={programs} />;
};

export default ProgramsListSavedContainer;
