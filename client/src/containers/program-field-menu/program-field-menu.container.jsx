import { useProgram } from "@/data/programs";

import { useModifyProgram } from "@/containers/program-menu/use-modify-program";

import ProgramFieldMenu from "./program-field-menu";

// `data` is { programId, field }: the program is read live, so a save changes the program as it is now.
const ProgramFieldMenuContainer = ({ data, closeModal }) => {
	const modifyProgram = useModifyProgram();
	const program = useProgram(data.programId);
	if (!program) return null;
	return (
		<ProgramFieldMenu
			program={program}
			field={data.field}
			closeModal={closeModal}
			modifyProgram={modifyProgram}
		/>
	);
};

export default ProgramFieldMenuContainer;
