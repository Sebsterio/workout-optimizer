import { connect } from "react-redux";
import { Link, Outlet } from "react-router";

import { Heading, Page, Stack, Text } from "@/components";
import { getIsAuthenticated } from "@/state/user/user.selectors";

// Account guard (layout route): the child routes need a signed-in account; otherwise a short message links to /account.
export const RequireAccount = ({ isAuthenticated }) => {
	if (isAuthenticated) return <Outlet />;
	return (
		<Page>
			<Stack>
				<Heading text="Account required" />
				<Text>Sign in to use this page.</Text>
				<Link to="/account">Go to the account page</Link>
			</Stack>
		</Page>
	);
};

const mapStateToProps = (state) => ({ isAuthenticated: getIsAuthenticated(state) });

export default connect(mapStateToProps)(RequireAccount);
