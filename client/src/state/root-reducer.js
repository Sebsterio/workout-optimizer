import { combineReducers } from "redux";
import { createMigrate, persistReducer } from "redux-persist";
import storage from "redux-persist/es/storage";

import errorReducer from "./error/error.reducer";
import logReducer from "./log/log.reducer";
import modalReducer from "./modal/modal.reducer";
import programsListReducer from "./programs-list/programs-list.reducer";
import programsReducer from "./programs/programs.reducer";
import userReducer from "./user/user.reducer";

// Persisted-state migrations, by version. A store saved before a version runs every later migration on load.
export const migrations = {
	// M4 step 8: the session is an httpOnly cookie; drop the JWT that older versions kept in user.token.
	1: (state) => {
		if (!state?.user || !("token" in state.user)) return state;
		const { token: _token, ...user } = state.user;
		return { ...state, user };
	},
};

const persistConfig = {
	key: "root",
	storage,
	version: 1,
	migrate: createMigrate(migrations, { debug: false }),
	whitelist: ["user", "log", "programsList"],
};

const programsPersistConfig = {
	key: "programs",
	storage,
	blacklist: ["fetched"],
};

const rootReducer = combineReducers({
	user: userReducer,
	log: logReducer,
	programs: persistReducer(programsPersistConfig, programsReducer),
	programsList: programsListReducer,
	modal: modalReducer,
	error: errorReducer,
});

export default persistReducer(persistConfig, rootReducer);
