import { call } from "@/api/call";
import { endpoints } from "@workout-optimizer/shared";

// error
import { clearError, getError } from "@/state/error/error.actions";
import { clearLocalLog } from "@/state/log/log.actions";
// log
import { createRemoteLog, removeRemoteLog, syncLog } from "@/state/log/log.operations";
import { clearLocalProgramsList } from "@/state/programs-list/programs-list.actions";
// programs-list
import {
	createRemoteProgramsList,
	removeRemoteProgramsList,
} from "@/state/programs-list/programs-list.operations";
import { clearLocalPrograms, setCurrentStandardProgram } from "@/state/programs/programs.actions";
// programs
import {
	removeAllRemotePrivatePrograms,
	syncPrograms,
	updateRemotePrograms,
} from "@/state/programs/programs.operations";

// other
// user
import * as $ from "./user.actions";

// ------------------------ loadUser ------------------------------

// Get user data using a locally saved token
// If not registered, fresh start
export const loadUser = () => (dispatch, getState) => {
	dispatch($.userLoading());
	const token = getState().user.token;
	call(endpoints.getUser, { token })
		.then((result) => {
			dispatch($.userLoaded(result));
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

// Create user db collection; get new token; create other db collections
export const register = (formData) => (dispatch) => {
	dispatch(clearError());
	dispatch($.userLoading());
	call(endpoints.register, { body: formData })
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

// Get new token and sync store
export const login = (formData) => (dispatch) => {
	dispatch(clearError());
	dispatch($.userLoading());
	call(endpoints.login, { body: formData })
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
export const logout = () => (dispatch) => {
	dispatch($.clearUserData());
	dispatch(clearLocalLog());
	dispatch(clearLocalPrograms());
	dispatch(clearLocalProgramsList());
	dispatch(setCurrentStandardProgram());
	localStorage.clear();
};

// ----------------------- closeAccount ----------------------------

// Remove all user data from db
export const closeAccount = (formData) => (dispatch, getState) => {
	dispatch(clearError());
	const token = getState().user.token;
	dispatch(removeRemoteLog(token));
	dispatch(removeRemoteProgramsList(token));
	dispatch(removeAllRemotePrivatePrograms(token));
	call(endpoints.deleteAccount, { body: formData, token })
		.then(() => dispatch(logout()))
		.catch((err) => dispatch(getError(err, "CLOSE_ACCOUNT_FAIL")));
};
