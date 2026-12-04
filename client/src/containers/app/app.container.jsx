import { useAuth } from "@/contexts/auth";
import { removeLegacyStorage } from "@/data/local-data";
import { ensureStarter } from "@/data/programs";
import { startSync } from "@/sync/sync-service";
import { useEffect } from "react";

import App from "./app";

// Startup: drop what the old (Redux) app left in localStorage, make sure there is a program, and start the sync
// service, which stays idle until the user is signed in.
const AppContainer = () => {
	const { userId, refresh } = useAuth();

	useEffect(() => {
		removeLegacyStorage();
		ensureStarter();
	}, []);

	useEffect(() => startSync({ userId, onUnauthorized: refresh }), [userId, refresh]);

	return <App />;
};

export default AppContainer;
