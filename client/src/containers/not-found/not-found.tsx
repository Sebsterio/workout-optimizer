import { Link } from "react-router";

import { Heading, Page, Stack } from "@/components";

const NotFound = () => (
	<Page>
		<Stack>
			<Heading text="Page not found" />
			<Link to="/">Go to the tracker</Link>
		</Stack>
	</Page>
);

export default NotFound;
