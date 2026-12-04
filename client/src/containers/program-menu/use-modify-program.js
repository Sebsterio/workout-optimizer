import { useCallback } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router";

import { programEditPath } from "@/routes/paths";
import { modifyProgram } from "@/state/programs/programs.operations";

// Modifies a program. Editing a public program saves a customized copy under a new id, so the editor's URL
// (/programs/:programId/edit) follows the copy; the first id stays the editor's React key.
export const useModifyProgram = () => {
	const dispatch = useDispatch();
	const navigate = useNavigate();
	return useCallback(
		(data) => {
			const newId = dispatch(modifyProgram(data));
			// editorKey keeps the editor mounted (and unsaved input alive) across the id change
			if (newId)
				navigate(programEditPath(newId), { replace: true, state: { editorKey: data.program.id } });
		},
		[dispatch, navigate]
	);
};
