import { useAlert } from "@/contexts/alert";

import ProtocolsPage from "./protocols.page";

const ProtocolsPageContainer = () => {
	const { clearAlert } = useAlert();
	return <ProtocolsPage clearError={clearAlert} />;
};

export default ProtocolsPageContainer;
