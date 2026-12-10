import type { RecoveryLevel } from "@/data/entry-utils";
import type { CSSProperties } from "react";

export const getIntensity = (intensity: number | undefined) =>
	intensity !== undefined && intensity < 3 ? intensity : "3";

export const getRecoveryLevelStyles = (
	recoveryLevel: RecoveryLevel
): CSSProperties & Record<`--${string}`, number> => ({
	"--background-width-multiplier": recoveryLevel.initial,
	"--background-pos-x-multiplier": recoveryLevel.initial - recoveryLevel.today,
});
