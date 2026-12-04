import React from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { BrowserRouter } from "react-router";
import { PersistGate } from "redux-persist/integration/react";

import AppContainer from "@/containers/app";
import { persistor, store } from "@/state";

import "@/style/global/index.scss";

createRoot(document.getElementById("root")).render(
	<React.StrictMode>
		<Provider store={store}>
			<PersistGate persistor={persistor}>
				<BrowserRouter useTransitions={false}>
					<AppContainer />
				</BrowserRouter>
			</PersistGate>
		</Provider>
	</React.StrictMode>
);
