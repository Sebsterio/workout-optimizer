import React, { useState } from "react";

import { Button, ColorPicker, Heading, Menu, Page, Row, Stack } from "components";
import { schemes, useThemeContext } from "theme";

const modes = ["light", "dark"]; // dark-low-contrast, hi-contrast, etc.

const OptionsPage = () => {
	const {
		mode: currentMode,
		setMode,
		name: themeName,
		id: themeId,
		setId: setTheme,
	} = useThemeContext();

	const [hasStorage, setHasStorage] = useState(!!localStorage.length);

	const clearStorage = () => {
		localStorage.clear();
		setHasStorage(!!localStorage.length);
	};

	return (
		<Page>
			<Stack>
				<Heading text="Options" />

				<hr />

				<Heading text={"Mode: " + currentMode} small />
				<Row>
					{modes.map((mode) => (
						<Button text={mode} handler={() => setMode(mode)} disabled={mode === currentMode} />
					))}
				</Row>

				<hr />

				<Menu size="m" header={<Heading text={"Theme: " + themeName} small />}>
					<ColorPicker items={schemes} selectedId={themeId} onSelect={setTheme} />
				</Menu>

				<hr />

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
