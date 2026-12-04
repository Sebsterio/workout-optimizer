import { CustomLevelInput, LevelButton } from ".";
import { useState } from "react";

import { Button, Row } from "@/components";

// The sync accepts whole numbers: intensity 0 to 10, rest 0 to 14 days
const clamp = (value, max) => Math.min(max, Math.max(0, Math.round(Number(value)) || 0));

export const LevelsSection = ({ field, intensity, rest, setIntensity, setRest, handleSubmit }) => {
	const [customLevels, setCustomLevels] = useState(false);

	const toggleCustomLevels = () => setCustomLevels(!customLevels);

	const isIntensityCurrent = (int) => int === intensity;

	return (
		<Row center>
			<Button text={customLevels ? "Standard" : "Custom"} handler={toggleCustomLevels} />

			{customLevels && (
				<>
					<CustomLevelInput
						name="intensity"
						value={intensity}
						handler={(val) => setIntensity(clamp(val, 10))}
					/>
					<CustomLevelInput name="rest" value={rest} handler={(val) => setRest(clamp(val, 14))} />
				</>
			)}

			{!customLevels &&
				field.levels.map(({ id, label, intensity, rest }) => (
					<LevelButton
						key={id}
						label={label}
						intensity={intensity}
						rest={rest}
						isActive={isIntensityCurrent(intensity)}
						handleSubmit={handleSubmit}
					/>
				))}
		</Row>
	);
};

export default LevelsSection;
