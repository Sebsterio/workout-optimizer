import { useModal } from "@/contexts/modal";

import TrackerField from "./tracker-field";

const TrackerFieldContainer = (props) => {
	const { openModal } = useModal();
	return <TrackerField {...props} openModal={openModal} />;
};

export default TrackerFieldContainer;
