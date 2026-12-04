import { useModal } from "@/contexts/modal";

import Modal from "./modal";

const ModalContainer = () => {
	const { data, mode, isOpen, closeModal } = useModal();
	return <Modal data={data} mode={mode} isOpen={isOpen} closeModal={closeModal} />;
};

export default ModalContainer;
