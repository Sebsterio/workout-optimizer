// Store seeding helpers shared by the component tests.
import { setCurrentStandardProgram, setEditedProgram } from "@/state/programs/programs.actions";
import { authSuccess, skipAuth } from "@/state/user/user.actions";

export const signedIn = (store, user = { token: "tok", name: "Ann", id: "u1" }) =>
	store.dispatch(authSuccess(user));

export const offline = (store) => store.dispatch(skipAuth());

export const withStandardProgram = (store) => store.dispatch(setCurrentStandardProgram());

export { setEditedProgram };
