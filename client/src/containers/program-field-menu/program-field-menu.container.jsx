import { useModifyProgram } from "@/containers/program-menu/use-modify-program";

import ProgramFieldMenu from "./program-field-menu";

const ProgramFieldMenuContainer = (props) => {
	const modifyProgram = useModifyProgram();
	return <ProgramFieldMenu {...props} modifyProgram={modifyProgram} />;
};

export default ProgramFieldMenuContainer;
