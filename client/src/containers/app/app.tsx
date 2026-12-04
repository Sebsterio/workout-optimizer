import { useAuth } from "@/contexts/auth";
import { useMode } from "@/data/meta";

import Header from "@/components/header";
import Alert from "@/containers/alert";
import Modal from "@/containers/modal";
import { AppRoutes, routes } from "@/routes";

import "./app.scss";

const App = () => {
	const { user } = useAuth();
	const mode = useMode();

	return (
		<div className="app">
			{(user || mode) && <Header routes={routes} />}
			<Alert />
			<main>
				<AppRoutes />
				<Modal />
			</main>
		</div>
	);
};

export default App;
