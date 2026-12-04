import { connect } from "react-redux";
import { Outlet } from "react-router";

import Spinner from "@/components/spinner";
import AccountPage from "@/containers/account";
import { getIsAuthenticated, getIsIncognito, getIsLoading } from "@/state/user/user.selectors";

import { Guarded } from "./route-error-boundary";

// Start guard (layout route): a spinner while the user loads, the child routes once the user is signed in or has
// chosen local mode, otherwise the start page (the account page) at whatever URL was opened.
export const RequireStart = ({ isAuthenticated, isIncognito, isLoading }) => {
	if (isLoading) return <Spinner />;
	if (isAuthenticated || isIncognito) return <Outlet />;
	return (
		<Guarded>
			<AccountPage />
		</Guarded>
	);
};

const mapStateToProps = (state) => ({
	isAuthenticated: getIsAuthenticated(state),
	isIncognito: getIsIncognito(state),
	isLoading: getIsLoading(state),
});

export default connect(mapStateToProps)(RequireStart);
