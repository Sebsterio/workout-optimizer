import { errorMessage, useAlert } from "@/contexts/alert";
import { useAuth } from "@/contexts/auth";
import { setMode, useMode } from "@/data/meta";

import AccountPage from "./account.page";

const AccountPageContainer = () => {
	const { user, signOut } = useAuth();
	const mode = useMode();
	const { showAlert, clearAlert } = useAlert();

	// "Use offline": the same database, no sync (ADR 0022)
	const useOffline = () => setMode("local");

	// Syncs, asks before dropping unsent changes, ends the session, clears the device. A failure stays signed in.
	const logout = async () => {
		clearAlert();
		try {
			await signOut();
		} catch (error) {
			showAlert(errorMessage(error));
		}
	};

	return (
		<AccountPage
			user={user}
			isLocal={mode === "local"}
			logout={logout}
			skipAuth={useOffline}
			clearError={clearAlert}
		/>
	);
};

export default AccountPageContainer;
