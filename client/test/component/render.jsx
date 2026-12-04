// Renders the app's UI the way it runs: the real root reducer and thunk in a Provider, inside a MemoryRouter. The
// persisted wrappers in the root reducer pass actions through until redux-persist's persistStore runs, so nothing here
// touches storage.
import { render } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { applyMiddleware, createStore } from "redux";
import thunk from "redux-thunk";

import { AppRoutes } from "@/routes";
import rootReducer from "@/state/root-reducer";
import { skipAuth } from "@/state/user/user.actions";

export const makeStore = (preloadedState) =>
	createStore(rootReducer, preloadedState, applyMiddleware(thunk));

// Reports the current location to the test (`getPath()` returns "/pathname")
const probe = { path: "" };
const LocationProbe = () => {
	probe.path = useLocation().pathname;
	return null;
};
export const getPath = () => probe.path;

const wrap = (store, url, children) => (
	<Provider store={store}>
		<MemoryRouter useTransitions={false} initialEntries={Array.isArray(url) ? url : [url]}>
			{children}
			<LocationProbe />
		</MemoryRouter>
	</Provider>
);

// Renders the real route table at `url`. Without a user in the store the start guard would show the account page, so
// by default the user chooses local mode first; pass `start: false` to test the guard itself, or seed `store`.
export const renderApp = (url = "/", { store = makeStore(), start = true } = {}) => {
	if (start) store.dispatch(skipAuth());
	const utils = render(wrap(store, url, <AppRoutes />));
	return { store, ...utils };
};

// Renders one component `ui` (a component function) at `url`, mounted on the route pattern `path` (default: the
// url itself), without the guards.
export const renderAt = (ui, { url = "/", path = url, store = makeStore() } = {}) => {
	const Ui = ui;
	const utils = render(
		wrap(
			store,
			url,
			<Routes>
				<Route path={path} element={<Ui />} />
			</Routes>
		)
	);
	return { store, ...utils };
};
