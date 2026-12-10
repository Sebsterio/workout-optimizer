import { CustomLevelInput, LevelButton } from ".";
import type { Target } from "@/data/protocol-targets";
import { useState } from "react";
import type { MouseEvent } from "react";

import { Button, Row } from "@/components";

// The sync accepts whole numbers: intensity 0 to 10, recovery 0 to 14 days
const clamp = (value: string, max: number) =>
	Math.min(max, Math.max(0, Math.round(Number(value)) || 0));

interface LevelsSectionProps {
	target: Target;
	intensity: number;
	recovery: number;
	setIntensity: (intensity: number) => void;
	setRecovery: (recovery: number) => void;
	handleSubmit: (e: MouseEvent<HTMLButtonElement>, intensity?: number, recovery?: number) => void;
}

export const LevelsSection = ({
	target,
	intensity,
	recovery,
	setIntensity,
	setRecovery,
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
					<CustomLevelInput
						name="recovery"
						value={recovery}
						handler={(val) => setRecovery(clamp(val, 14))}
					/>
				</>
			)}

			{!customLevels &&
				target.levels.map(({ id, label, intensity, recovery }) => (
					<LevelButton
						key={id}
						label={label}
						intensity={intensity}
						recovery={recovery}
						isActive={isIntensityCurrent(intensity)}
						handleSubmit={handleSubmit}
					/>
				))}
		</Row>
	);
};

export default LevelsSection;
