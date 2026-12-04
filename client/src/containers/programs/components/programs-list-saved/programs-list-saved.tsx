import type { SavedProgram } from "@/data/programs";

import { Stack } from "@/components";

import { ProgramSnippet } from "../index";

interface ProgramsListSavedProps {
	programs: SavedProgram[];
	editProgram: (program: SavedProgram) => void;
}

const ProgramsList = ({ programs, editProgram }: ProgramsListSavedProps) => {
	return (
		<Stack compact>
			{programs.map((program) => (
				<ProgramSnippet
					key={program.id}
					program={program}
					programsLength={programs.length}
					open={() => editProgram(program)}
				/>
			))}
		</Stack>
	);
};

export default ProgramsList;
