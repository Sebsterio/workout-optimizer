export const getIntensity = (intensity) => (intensity < 3 ? intensity : "3");

export const getRestLevelStyles = (restLevel) => ({
	"--background-width-multiplier": restLevel.initial,
	"--background-pos-x-multiplier": restLevel.initial - restLevel.today,
});
