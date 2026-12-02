import React, { useEffect } from "react";
import { Route, Switch } from "react-router-dom";

import Header from "components/header";
import Spinner from "components/spinner";
import AccountPage from "containers/account";
import Alert from "containers/alert";
import Modal from "containers/modal";
import routes from "routes";

import "./app.scss";

const App = ({ isAuthenticated, isIncognito, isLoading, loadUser }) => {
	useEffect(loadUser, [loadUser]);

	const userIsDefined = isAuthenticated || isIncognito;

	const pages = routes.map((route) => {
		const { path, component } = route;
		return <Route exact path={path} component={component} key={path} />;
	});

	return (
		<div className="app app__background app__background--animated">
			{userIsDefined && <Header routes={routes} />}
			<Alert />

			{/* TEMP */}
			{/* <div className="ui-glass__card">
				<p>ui-glass</p>
				<p>ui-glass</p>
				<p>ui-glass</p>
			</div> */}

			<main>
				{isLoading ? <Spinner /> : userIsDefined ? <Switch>{pages}</Switch> : <AccountPage />}
				<Modal />
			</main>
		</div>
	);
};

export default App;
