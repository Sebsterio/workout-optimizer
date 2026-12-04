import { deleteAccount, getSession, signIn, signOut, signUp } from "@/api/auth";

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
export const logout = () => async (dispatch) => {
	// End the session on the server; a failure (e.g. offline) must not stop the local clean-up
	await signOut().catch(() => {});
	dispatch($.clearUserData());
	dispatch(clearLocalLog());
	dispatch(clearLocalPrograms());
	dispatch(clearLocalProgramsList());
	dispatch(setCurrentStandardProgram());
	localStorage.clear();
};

// ----------------------- closeAccount ----------------------------

// Delete the account with the password. The server deletes the user's log, programs and programs list in the same
// transaction, after checking the password; on failure nothing is deleted.
export const closeAccount = (formData) => (dispatch) => {
	dispatch(clearError());
	deleteAccount(formData.password)
		.then(() => dispatch(logout()))
		.catch((err) => dispatch(getError(err, "CLOSE_ACCOUNT_FAIL")));
};
