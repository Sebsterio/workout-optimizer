import { CustomLevelInput, LevelButton } from ".";
import type { Field } from "@/data/program-fields";
import { useState } from "react";
import type { MouseEvent } from "react";

import { Button, Row } from "@/components";

// The sync accepts whole numbers: intensity 0 to 10, rest 0 to 14 days
const clamp = (value: string, max: number) =>
	Math.min(max, Math.max(0, Math.round(Number(value)) || 0));

interface LevelsSectionProps {
	field: Field;
	intensity: number;
	rest: number;
	setIntensity: (intensity: number) => void;
	setRest: (rest: number) => void;
	handleSubmit: (e: MouseEvent<HTMLButtonElement>, intensity?: number, rest?: number) => void;
}

export const LevelsSection = ({
	field,
	intensity,
	rest,
	setIntensity,
	setRest,
	handleSubmit,
}: LevelsSectionProps) => {
	const [customLevels, setCustomLevels] = useState(false);

	const toggleCustomLevels = () => setCustomLevels(!customLevels);

	const isIntensityCurrent = (int: number) => int === intensity;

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
