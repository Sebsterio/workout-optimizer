import { deleteAccount, getSession, signIn, signOut, signUp } from "@/api/auth";
import { isApiError } from "@/api/call";

// error
import { clearError, getError } from "@/state/error/error.actions";
import { clearLocalLog } from "@/state/log/log.actions";
// log
import { createRemoteLog, syncLog } from "@/state/log/log.operations";
import { clearLocalProgramsList } from "@/state/programs-list/programs-list.actions";
// programs-list
import { createRemoteProgramsList } from "@/state/programs-list/programs-list.operations";
import { clearLocalPrograms, setCurrentStandardProgram } from "@/state/programs/programs.actions";
// programs
import { syncPrograms, updateRemotePrograms } from "@/state/programs/programs.operations";

// other
// user
import { isIncognito } from "../utils";

import * as $ from "./user.actions";

// ------------------------ loadUser ------------------------------

// Ask for the session (an httpOnly cookie the browser sends by itself)
// If there is none, fresh start
export const loadUser = () => (dispatch, getState) => {
	dispatch($.userLoading());
	getSession()
		.then((user) => {
			if (!user) throw new Error("no session");
			dispatch($.userLoaded(user));
			dispatch(syncLog());
			dispatch(syncPrograms());
		})
		// NOTE: Don't getError (causes redundant alert on startup)
		.catch(() => {
			dispatch($.loadUserFail());

			// On first run (persistor empty) load standardProgram
			const currentProgram = getState().programs.saved[0];
			const firstRun = !currentProgram.id;
			if (firstRun) dispatch(setCurrentStandardProgram());
		});
};

// ------------------------ register ------------------------------

// Create the account (the server starts the session); create the other db collections
export const register = (formData) => (dispatch) => {
	dispatch(clearError());
	dispatch($.userLoading());
	signUp(formData)
		.then((result) => {
			dispatch($.authSuccess(result));
			dispatch(createRemoteLog());
			return dispatch(createRemoteProgramsList()); // blocking
		})
		.then(() => dispatch(updateRemotePrograms()))
		.catch((err) => {
			dispatch(getError(err, "REGISTER_FAIL"));
			dispatch($.clearUserData());
		});
};

// -------------------------- login ------------------------------

// Start a session and sync store
export const login = (formData) => (dispatch) => {
	dispatch(clearError());
	dispatch($.userLoading());
	signIn(formData)
		.then((result) => {
			dispatch($.authSuccess(result));
			dispatch(syncLog());
			dispatch(syncPrograms());
		})
		.catch((err) => {
			dispatch(getError(err, "LOGIN_FAIL"));
			dispatch($.clearUserData());
		});
};

// -------------------------- logout ------------------------------

// Clear store and persistor; fresh start
const clearLocalData = (dispatch) => {
	dispatch($.clearUserData());
	dispatch(clearLocalLog());
	dispatch(clearLocalPrograms());
	dispatch(clearLocalProgramsList());
	dispatch(setCurrentStandardProgram());
	localStorage.clear();
};

// End the session on the server, then clear local data. The session cookie is httpOnly, so only the server can end
// it: if sign-out fails (offline, server down), the user stays signed in and sees an error, rather than looking signed
// out while the next load would sign them back in. A 401 means there's no session to end (e.g. it expired).
export const logout = () => async (dispatch, getState) => {
	if (!isIncognito(getState)) {
		try {
			await signOut();
		} catch (err) {
			if (!(isApiError(err) && err.status === 401)) {
				dispatch(
					getError(
						new Error("Couldn't sign out. Check your connection and try again."),
						"LOGOUT_FAIL"
					)
				);
				return;
			}
		}
	}
	clearLocalData(dispatch);
};

// ----------------------- closeAccount ----------------------------

// Delete the account with the password. The server checks the password first; then it deletes the user's log,
// programs and programs list (one transaction) and Better Auth deletes the account and its sessions. On failure
// nothing is deleted. The session is gone with the account, so only local data is left to clear.
export const closeAccount = (formData) => (dispatch) => {
	dispatch(clearError());
	deleteAccount(formData.password)
		.then(() => clearLocalData(dispatch))
		.catch((err) => dispatch(getError(err, "CLOSE_ACCOUNT_FAIL")));
};
