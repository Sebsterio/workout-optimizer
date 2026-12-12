import { useModal } from "@/contexts/modal";
import { useLayoutEffect } from "react";

import TrackerPage from "./tracker.page";

const TrackerPageContainer = () => {
	const { cancelOpening } = useModal();
	// A cell whose entry is still being read must not open over another page. A layout effect, so that its cleanup runs
	// as the Tracker leaves and not some time after
	useLayoutEffect(() => cancelOpening, [cancelOpening]);
	return <TrackerPage cellSize={90} />;
};

export default TrackerPageContainer;
