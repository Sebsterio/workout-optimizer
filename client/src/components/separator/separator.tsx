import "./separator.scss";

export const Separator = ({ text }: { text?: string }) => (
	<div className="separator">
		<div className="separator-line"></div>
		{text && <span className="separator-text">{text}</span>}
	</div>
);

export default Separator;
