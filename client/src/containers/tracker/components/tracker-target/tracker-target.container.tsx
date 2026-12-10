import { useModal } from "@/contexts/modal";

import TrackerTarget from "./tracker-target";
import type { TrackerTargetProps } from "./tracker-target";

const TrackerTargetContainer = (props: Omit<TrackerTargetProps, "openModal">) => {
	const { openModal } = useModal();
	return <TrackerTarget {...props} openModal={openModal} />;
};

export default TrackerTargetContainer;
