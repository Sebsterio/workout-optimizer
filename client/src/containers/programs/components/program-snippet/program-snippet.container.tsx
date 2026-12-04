import { useReport } from "@/contexts/alert";
import {
	deleteProgram,
	duplicateProgram,
	setCurrentProgram,
	useCurrentProgram,
	useProgram,
} from "@/data/programs";

import ProgramSnippet from "./program-snippet";
import type { ProgramSnippetParentProps } from "./program-snippet";

const ProgramSnippetContainer = (props: ProgramSnippetParentProps) => {
	const { program } = props;
	const report = useReport();
	const current = useCurrentProgram();
	// "Saved" means a program record with this id exists (a library program is saved under its own id)
	const saved = useProgram(program.id);

	return (
		<ProgramSnippet
			{...props}
			isActivated={current?.id === program.id}
			isSaved={!!saved}
			activate={() => report(() => setCurrentProgram(program.id))}
			duplicate={() => report(() => duplicateProgram(program.id))}
			remove={() => report(() => deleteProgram(program.id))}
		/>
	);
};

export default ProgramSnippetContainer;
