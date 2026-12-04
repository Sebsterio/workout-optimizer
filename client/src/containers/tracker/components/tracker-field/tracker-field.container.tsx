import { useModal } from "@/contexts/modal";

import TrackerField from "./tracker-field";
import type { TrackerFieldProps } from "./tracker-field";

const TrackerFieldContainer = (props: Omit<TrackerFieldProps, "openModal">) => {
	const { openModal } = useModal();
	return <TrackerField {...props} openModal={openModal} />;
};

export default TrackerFieldContainer;
