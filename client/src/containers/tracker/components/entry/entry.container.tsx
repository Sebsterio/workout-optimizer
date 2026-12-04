import { useModal } from "@/contexts/modal";

import Entry from "./entry";
import type { EntryProps } from "./entry";

const EntryContainer = (props: Omit<EntryProps, "openModal" | "datePicked" | "isPickingDate">) => {
	const { openModal, datePicked, isPickingDate } = useModal();
	return (
		<Entry {...props} openModal={openModal} datePicked={datePicked} isPickingDate={isPickingDate} />
	);
};

export default EntryContainer;
