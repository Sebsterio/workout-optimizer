import { useAlert } from "@/contexts/alert";

import ProgramsPage from "./programs.page";

const ProgramsPageContainer = () => {
	const { clearAlert } = useAlert();
	return <ProgramsPage clearError={clearAlert} />;
};

export default ProgramsPageContainer;
