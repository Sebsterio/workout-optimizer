import { useEffect } from "react";

import Header from "@/components/header";
import Alert from "@/containers/alert";
import Modal from "@/containers/modal";
import { AppRoutes, routes } from "@/routes";

import "./app.scss";

const App = ({ isAuthenticated, isIncognito, loadUser }) => {
	useEffect(loadUser, [loadUser]);

	const userIsDefined = isAuthenticated || isIncognito;

	return (
		<div className="app">
			{userIsDefined && <Header routes={routes} />}
			<Alert />
			<main>
				<AppRoutes />
				<Modal />
			</main>
		</div>
	);
};

export default App;
