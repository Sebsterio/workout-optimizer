import type { RestLevel } from "@/data/log-utils";
import type { CSSProperties } from "react";

export const getIntensity = (intensity: number | undefined) =>
	intensity !== undefined && intensity < 3 ? intensity : "3";

export const getRestLevelStyles = (
	restLevel: RestLevel
): CSSProperties & Record<`--${string}`, number> => ({
	"--background-width-multiplier": restLevel.initial,
	"--background-pos-x-multiplier": restLevel.initial - restLevel.today,
});
