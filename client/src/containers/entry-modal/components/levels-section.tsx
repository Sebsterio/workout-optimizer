import { CustomLevelInput, LevelButton } from ".";
import type { Target } from "@/data/protocol-targets";
import type { EntryLevel } from "@workout-optimizer/shared";
import { useState } from "react";
import type { MouseEvent } from "react";

import { Button, Row } from "@/components";

// The sync accepts whole numbers: intensity 0 to 10, recovery 0 to 14 days
const clamp = (value: string, max: number) =>
	Math.min(max, Math.max(0, Math.round(Number(value)) || 0));

interface LevelsSectionProps {
	target: Target;
	/** The entry's level snapshot; null for none. */
	level: EntryLevel | null;
	/** Whether a level set now is done (today or a past day) or planned (a future day). */
	levelDone: boolean;
	setCustom: (intensity: number, recovery: number) => void;
	handleSubmit: (e: MouseEvent<HTMLButtonElement>, level?: EntryLevel) => void;
}

export const LevelsSection = ({
	target,
	level,
	levelDone,
	setCustom,
	handleSubmit,
}: LevelsSectionProps) => {
	const intensity = level?.intensity ?? 0;
	const recovery = level?.recovery ?? 0;
	const [customLevels, setCustomLevels] = useState(false);

	const toggleCustomLevels = () => setCustomLevels(!customLevels);

	// The snapshot's level id marks its button (M-21); a custom level (no id) marks the buttons of its intensity
	const isCurrent = (id: string, int: number) =>
		level?.levelId ? id === level.levelId : !!level && int === intensity;

	return (
		<Row center>
			<Button text={customLevels ? "Standard" : "Custom"} handler={toggleCustomLevels} />

			{customLevels && (
				<>
					<CustomLevelInput
						name="intensity"
						value={intensity}
						handler={(val) => setCustom(clamp(val, 10), recovery)}
					/>
					<CustomLevelInput
						name="recovery"
						value={recovery}
						handler={(val) => setCustom(intensity, clamp(val, 14))}
					/>
				</>
			)}

			{!customLevels &&
				target.levels.map((lvl) => (
					<LevelButton
						key={lvl.id}
						label={lvl.label}
						intensity={lvl.intensity}
						recovery={lvl.recovery}
						isActive={isCurrent(lvl.id, lvl.intensity)}
						handleSubmit={(e) =>
							handleSubmit(e, {
								levelId: lvl.id,
								intensity: lvl.intensity,
								recovery: lvl.recovery,
								done: levelDone,
							})
						}
					/>
				))}
		</Row>
	);
};

export default LevelsSection;
