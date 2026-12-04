import { useAlert } from "@/contexts/alert";

import Alert from "./alert";

const AlertContainer = () => {
	const { message, clearAlert } = useAlert();
	return <Alert errorMessage={message} clearError={clearAlert} />;
};

export default AlertContainer;
