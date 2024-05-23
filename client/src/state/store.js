import { applyMiddleware, compose, createStore } from "redux";
import { createLogger } from "redux-logger";
import { persistStore } from "redux-persist";
import thunk from "redux-thunk";

import rootReducer from "./root-reducer";

const isDev = process.env.NODE_ENV === "development";
const isClient = typeof window !== "undefined";

const initialState = {};

const loggerConfig = {
	level: "info",
	collapsed: true,
	duration: true,
};

const middlewares = [thunk];

if (isDev && isClient) middlewares.push(createLogger(loggerConfig));

const devCompose = isClient && window.__REDUX_DEVTOOLS_EXTENSION_COMPOSE__;
const composeEnhancers = devCompose || compose;
const enhancers = composeEnhancers(applyMiddleware(...middlewares));

export const store = createStore(rootReducer, initialState, enhancers);
export const persistor = persistStore(store);
