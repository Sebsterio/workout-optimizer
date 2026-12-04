// Renders a container the way the app does: the real root reducer and thunk in a Provider, inside a MemoryRouter at
// the route's path. The persisted wrappers in the root reducer pass actions through until redux-persist's persistStore
// runs, so nothing here touches storage.
import { render } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, Route } from "react-router-dom";
import { applyMiddleware, createStore } from "redux";
import thunk from "redux-thunk";

import rootReducer from "@/state/root-reducer";

export const makeStore = (preloadedState) =>
	createStore(rootReducer, preloadedState, applyMiddleware(thunk));

// Renders `ui` at `url`. `path` is the route pattern the component is mounted on (default: exact match of `url`).
export const renderAt = (ui, { url = "/", path = url, store = makeStore() } = {}) => {
	const utils = render(
		<Provider store={store}>
			<MemoryRouter initialEntries={[url]}>
				<Route exact path={path} component={ui} />
			</MemoryRouter>
		</Provider>
	);
	return { store, ...utils };
};
