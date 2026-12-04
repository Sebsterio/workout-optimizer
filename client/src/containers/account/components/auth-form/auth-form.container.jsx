import { errorMessage, useAlert } from "@/contexts/alert";
import { useAuth } from "@/contexts/auth";

import Form from "./auth-form";

// Each action clears the alert, runs, and shows the failure (the server's message when it sent one) as an alert.
const AuthFormContainer = (props) => {
	const { signIn, signUp, deleteAccount } = useAuth();
	const { showAlert, clearAlert } = useAlert();

	const act = (action) => async (data) => {
		clearAlert();
		try {
			await action(data);
		} catch (error) {
			showAlert(errorMessage(error));
		}
	};

	return (
		<Form
			{...props}
			login={act(signIn)}
			register={act(signUp)}
			update={() => {}}
			connect={() => {}}
			remove={act(({ password }) => deleteAccount(password))}
		/>
	);
};

export default AuthFormContainer;
