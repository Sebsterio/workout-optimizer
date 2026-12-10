import type { ModalData, ModalMode } from "@/contexts/modal";
import { formatLine, getCompletion } from "@/data/entry-utils";
import type { RecoveryLevel } from "@/data/entry-utils";
import type { CSSProperties } from "react";

import type { EntryCell } from "@/containers/entry-modal/entry-modal";

import { getIntensity, getRecoveryLevelStyles } from "./entry.utils";

import "./entry.scss";

export interface EntryProps extends Omit<EntryCell, "template"> {
	recoveryLevel: RecoveryLevel | null;
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
	isPickingDate: boolean;
	datePicked: (cell: ModalData) => void;
}

const Entry = ({
	date,
	dateOffset,
	target,
	entry,
	recoveryLevel,
	openModal,
	isPickingDate,
	datePicked,
}: EntryProps) => {
	const intensity = entry?.level?.intensity;

	const handleClick = () => {
		if (isPickingDate) datePicked({ date, dateOffset, target, entry });
		else openModal({ mode: "entry", data: { date, dateOffset, target, entry } });
	};

	// Entry element (main container)
	let entryClass = "entry";
	let entryStyles: CSSProperties = {};
	if (isPickingDate) entryClass += " entry--selecting";
	if (intensity !== undefined && intensity >= 0) entryClass += " entry--activity";
	else if (recoveryLevel) {
		entryClass += ` entry--recovery`;
		entryStyles = getRecoveryLevelStyles(recoveryLevel);
	}

	// Intensity element (overlay, stretched)
	const intensityClass = `entry__exercise entry__exercise--intensity-${getIntensity(intensity)}`;

	// Details element (the entry's lines, centered)
	const lines = entry ? entry.details.map((line) => formatLine(line, target)).filter(Boolean) : [];
	const detailsClass = `entry__details entry__details--${getCompletion(entry)}`;

	return (
		<div className={entryClass} style={entryStyles} onClick={handleClick}>
			{/* Intensity marker */}
			{intensity !== undefined && intensity >= 0 && <div className={intensityClass} />}

			{/* Details, one string per line */}
			{lines.length > 0 && (
				<div className={detailsClass}>
					{lines.map((text, i) => (
						<div key={i} className="entry__details-line">
							{text}
						</div>
					))}
				</div>
			)}
		</div>
	);
};

export default Entry;
