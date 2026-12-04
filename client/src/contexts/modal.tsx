// The modal (the menus that open over a page) and the pick-date flow of "Duplicate" in the log-entry menu. Replaces
// the Redux `modal` slice. The modal's state isn't persisted.
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type ModalMode = "log-entry" | "program-field" | "program";

// The data differs by mode (each menu documents its own); the modal only carries it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ModalData = Record<string, any>;

interface ModalState {
	isOpen: boolean;
	isPickingDate: boolean;
	mode: ModalMode | null;
	data: ModalData;
}

interface ModalValue extends ModalState {
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
	closeModal: () => void;
	/** Closes the modal but keeps its data; the next click on a tracker cell calls `datePicked`. */
	pickDate: () => void;
	/** Reopens the log-entry menu on the picked cell. The entry it was opened on becomes the template. */
	datePicked: (cell: ModalData) => void;
}

const CLOSED: ModalState = { isOpen: false, isPickingDate: false, mode: null, data: {} };
const ModalContext = createContext<ModalValue | null>(null);

export function ModalProvider({ children }: { children: ReactNode }) {
	const [state, setState] = useState<ModalState>(CLOSED);

	const openModal = useCallback(
		({ mode, data }: { mode: ModalMode; data: ModalData }) =>
			setState((s) => ({ ...s, isOpen: true, mode, data })),
		[]
	);
	const closeModal = useCallback(() => setState(CLOSED), []);
	const pickDate = useCallback(
		() => setState((s) => ({ ...s, isPickingDate: true, isOpen: false })),
		[]
	);
	const datePicked = useCallback(
		(cell: ModalData) =>
			setState((s) => ({
				...s,
				isOpen: true,
				isPickingDate: false,
				data: { ...s.data, ...cell, template: s.data.template ?? s.data.entry },
			})),
		[]
	);

	const value = useMemo(
		() => ({ ...state, openModal, closeModal, pickDate, datePicked }),
		[state, openModal, closeModal, pickDate, datePicked]
	);
	return <ModalContext.Provider value={value}>{children}</ModalContext.Provider>;
}

export function useModal(): ModalValue {
	const value = useContext(ModalContext);
	if (!value) throw new Error("useModal needs a ModalProvider");
	return value;
}
