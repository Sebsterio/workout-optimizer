import { useReport } from "@/contexts/alert";
import { saveProgram } from "@/data/programs";
import type { SavedProgram } from "@/data/programs";
import type { ProgramData } from "@workout-optimizer/shared";
import { useCallback } from "react";

// Saves a change to a program: `changes` replaces some of name, description and fields. The program is edited in
// place, also when it came from the library (it is the user's own once saved), so the editor's URL never changes.
export const useModifyProgram = () => {
	const report = useReport();
	return useCallback(
		(program: SavedProgram, changes: Partial<ProgramData>) => {
			const { id, name, description, fields } = { ...program, ...changes };
			report(() => saveProgram(id, { name, description, fields }));
		},
		[report]
	);
};
