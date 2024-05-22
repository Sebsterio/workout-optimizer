import React from "react";

import { useThemeContext } from "theme";

import "./color-viewer.scss";

const rowStyle = {
	display: "flex",
	justifyContent: "space-between",
	padding: "5px 7px",
};

const Row = ({ inverse, rounded, backdropFilter, mini }) => (
	<div style={{ ...rowStyle, backdropFilter, height: 36 }}>
		{!mini && <span style={{ color: inverse }}>inv</span>}
		{!mini && <span style={{ color: rounded }}>mono</span>}
	</div>
);

const Box = ({ color, mini, ...props }) => (
	<div style={{ width: mini ? 30 : 100, background: color }}>
		<Row {...{ mini, ...props }} backdropFilter="brightness(115%)" />
		<Row {...{ mini, ...props }} />
		<Row {...{ mini, ...props }} backdropFilter="brightness(85%)" />
	</div>
);
const getLevel = (i) => (i === 0 ? 0.5 : i === 10 ? 9.5 : i) * 100;

export const ColorViewer = () => {
	const { palette } = useThemeContext();

	/// TEMP
	// prettier-ignore
	return (
		<>
			<div className="ColorViewer__palette">
				{[...Array(11)].map((_, i) => 
					<div key={i} className={"test bg-" + getLevel(i)}>{getLevel(i)}</div>
				)}
			</div>

			<div className="ColorViewer__palette">
				{[...Array(11)].map((_, i) => 
					<div key={i} className={"test bg1-" + getLevel(i)}>{getLevel(i)}</div>
				)}
			</div>

			<div className="ColorViewer__scheme" style={{}}>
				<div style={{ display: "flex" }}>
					<Box {...palette.analogLeft} />
					<Box {...palette.base} />
					<Box {...palette.analogRight} />
				</div>
				<div style={{ display: "flex" }}>
					<Box {...palette.base} mini />
					<Box {...palette.complement} />
					<Box {...palette.base} mini />
				</div>
			</div>
		</>
	);
};

export default ColorViewer;
