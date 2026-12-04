import { connect } from "react-redux";
import { useLocation, useParams } from "react-router";

import NotFound from "@/containers/not-found";
import { openModal } from "@/state/modal/modal.actions";
import { publishProgram } from "@/state/programs/programs.operations";
import { getSavedProgramById } from "@/state/programs/programs.selectors";

import ProgramMenu from "./program-menu";
import { useModifyProgram } from "./use-modify-program";

const mapStateToProps = (state, { programId }) => ({
	program: getSavedProgramById(state, programId),
});

const mapDispatchToProps = (dispatch) => ({
	publish: (program) => dispatch(publishProgram(program)),
	openModal: (data) => dispatch(openModal(data)),
});

const ProgramMenuContainer = ({ program, editorKey, ...props }) => {
	const modify = useModifyProgram();
	// An id that isn't a saved program (a stale link, cleared storage)
	if (!program) return <NotFound />;
	// Keyed on the id so the name and description inputs start over for another program; a public program's copy
	// keeps the key of the original (see use-modify-program.js), so unsaved input survives
	return <ProgramMenu key={editorKey} program={program} modify={modify} {...props} />;
};

const Connected = connect(mapStateToProps, mapDispatchToProps)(ProgramMenuContainer);

// The route element: takes the program id from the URL
const ProgramMenuRoute = () => {
	const { programId } = useParams();
	const { state } = useLocation();
	return <Connected programId={programId} editorKey={state?.editorKey ?? programId} />;
};

export default ProgramMenuRoute;
