import type { MouseEvent } from "react";

import "./level-button.scss";

interface LevelButtonProps {
	label: string;
	intensity: number;
	recovery: number;
	handleSubmit: (e: MouseEvent<HTMLButtonElement>, intensity: number, recovery: number) => void;
	isActive: boolean;
}

export const LevelButton = ({
	label,
	intensity,
	recovery,
	handleSubmit,
	isActive,
}: LevelButtonProps) => {
	const classes =
		"level-button" +
		" level-button--level-" +
		(intensity <= 3 ? intensity : "3") +
		(isActive ? " level-button--current" : "");

	const getRecoveryMsg = (recovery: number) =>
		recovery > 1 ? recovery + " days" : recovery === 1 ? recovery + " day" : "none";

	return (
		<button className={classes} onClick={(e) => handleSubmit(e, intensity, recovery)}>
			<div className="level-button__label">{label}</div>
			<div className="level-button__note">Recovery: {getRecoveryMsg(recovery)}</div>
		</button>
	);
};
