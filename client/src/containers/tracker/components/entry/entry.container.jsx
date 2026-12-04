import { useModal } from "@/contexts/modal";

import Entry from "./entry";

const EntryContainer = (props) => {
	const { openModal, datePicked, isPickingDate } = useModal();
	return (
		<Entry {...props} openModal={openModal} datePicked={datePicked} isPickingDate={isPickingDate} />
	);
};

export default EntryContainer;
