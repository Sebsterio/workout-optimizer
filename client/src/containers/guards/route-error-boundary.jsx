import { Component } from "react";
import { Link, useLocation } from "react-router";

import { Button, Heading, Page, Stack, Text } from "@/components";

// Declarative mode has no `errorElement`, so each top-level route wraps its element in this boundary. A render error
// shows a recoverable message instead of a blank app; "Try again" and any navigation reset it.
export class RouteErrorBoundary extends Component {
	state = { error: null };

	static getDerivedStateFromError(error) {
		return { error };
	}

	componentDidUpdate(prevProps) {
		if (this.state.error && prevProps.resetKey !== this.props.resetKey) this.reset();
	}

	reset = () => this.setState({ error: null });

	render() {
		if (!this.state.error) return this.props.children;
		return (
			<Page>
				<Stack>
					<Heading text="Something went wrong" />
					<Text>This page failed to load.</Text>
					<Button text="Try again" handler={this.reset} />
					<Link to="/">Go to the tracker</Link>
				</Stack>
			</Page>
		);
	}
}

// Resets on location change
export const Guarded = ({ children }) => {
	const { key } = useLocation();
	return <RouteErrorBoundary resetKey={key}>{children}</RouteErrorBoundary>;
};
