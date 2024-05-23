import React, { useState } from "react";

import { Button, Heading, Page, Stack } from "components";

const OptionsPage = () => {
	const [hasStorage, setHasStorage] = useState(!!localStorage.length);

	const clearStorage = () => {
		localStorage.clear();
		setHasStorage(!!localStorage.length);
	};

	return (
		<Page>
			<Stack>
				<Heading text="Options" />

				<Button
					text={hasStorage ? "Clear cache" : "Cache cleared"}
					handler={clearStorage}
					disabled={!hasStorage} //
				/>
			</Stack>
		</Page>
	);
};

export default OptionsPage;
