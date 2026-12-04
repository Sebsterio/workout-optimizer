import "./alert.scss";

interface AlertProps {
	errorMessage: string;
	clearError: () => void;
}

const Alert = ({ errorMessage, clearError }: AlertProps) => {
	if (errorMessage)
		return (
			<div className="alert">
				<div className="alert__message">{errorMessage}</div>
				<div className="alert__close" onClick={clearError}>
					X
				</div>
			</div>
		);

	return null;
};

export default Alert;
