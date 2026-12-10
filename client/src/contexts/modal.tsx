// The modal (the menus that open over a page), the pick mode of "Duplicate" in the Entry modal (D-1 to D-3), and the
// toast that follows a Delete there (M-17). Replaces the Redux `modal` slice. None of this state is persisted.
import type { EntryData } from "@workout-optimizer/shared";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

export type ModalMode = "entry" | "protocol-target" | "protocol";

// The data differs by mode (each menu documents its own); the modal only carries it.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ModalData = Record<string, any>;

/** What the Delete toast shows and what Undo writes back (M-17). */
export interface DeletedEntry {
	entry: EntryData;
	summary: string;
}

interface ModalState {
	isOpen: boolean;
	mode: ModalMode | null;
	data: ModalData;
	/** Duplicate: the source cell, holding its saved entry, while the user picks a destination (D-1, D-5). */
	picking: ModalData | null;
	/** Duplicate: the picked destination that already holds an entry, until the user confirms (D-3). */
	confirming: ModalData | null;
	deleted: DeletedEntry | null;
}

interface ModalValue extends ModalState {
	isPickingDate: boolean;
	openModal: (modal: { mode: ModalMode; data: ModalData }) => void;
	/** Closes the modal; it also ends a Duplicate. The toast stays. */
	closeModal: () => void;
	/** Hides the Entry modal and waits for a destination cell; `source` is the cell with its saved entry (D-1, D-5). */
	startDuplicate: (source: ModalData) => void;
	/** Leaves the pick mode, and the source's modal returns (D-1). */
	cancelPicking: () => void;
	/** The cell clicked in the pick mode: a filled one asks first (D-3), an empty one opens the copy (D-2). */
	datePicked: (cell: ModalData) => void;
	/** Opens the copy on the destination that asked; Save will replace its entry (D-3). */
	confirmReplace: () => void;
	/** Leaves the destination as it was, and the pick mode goes on (D-3). */
	cancelReplace: () => void;
	showDeleted: (deleted: DeletedEntry) => void;
	dismissDeleted: () => void;
}

const CLOSED = { isOpen: false, mode: null, data: {}, picking: null, confirming: null };
const ModalContext = createContext<ModalValue | null>(null);

// Opening the Entry modal on the cell whose entry the toast could restore ends the toast: Undo would otherwise
// overwrite what the user writes there next (M-17)
const toastAfterOpening = (deleted: DeletedEntry | null, mode: ModalMode, cell: ModalData) =>
	deleted &&
	mode === "entry" &&
	deleted.entry.date === cell.date &&
	deleted.entry.targetId === cell.target?.id
		? null
		: deleted;

// The Entry modal on a destination, prefilled with the source's saved entry (D-2)
const copyOnto = (s: ModalState, cell: ModalData): ModalState => ({
	...s,
	isOpen: true,
	mode: "entry",
	data: { ...cell, template: s.picking?.entry },
	picking: null,
	confirming: null,
	deleted: toastAfterOpening(s.deleted, "entry", cell),
});

export function ModalProvider({ children }: { children: ReactNode }) {
	const [state, setState] = useState<ModalState>({ ...CLOSED, deleted: null });

	const openModal = useCallback(
		({ mode, data }: { mode: ModalMode; data: ModalData }) =>
			setState((s) => ({
				...s,
				...CLOSED,
				isOpen: true,
				mode,
				data,
				deleted: toastAfterOpening(s.deleted, mode, data),
			})),
		[]
	);
	const closeModal = useCallback(() => setState((s) => ({ ...s, ...CLOSED })), []);
	const startDuplicate = useCallback(
		(source: ModalData) => setState((s) => ({ ...s, ...CLOSED, picking: source })),
		[]
	);
	const cancelPicking = useCallback(
		() =>
			setState((s) =>
				s.picking ? { ...s, ...CLOSED, isOpen: true, mode: "entry", data: s.picking } : s
			),
		[]
	);
	const datePicked = useCallback(
		(cell: ModalData) =>
			setState((s) => {
				if (!s.picking) return s;
				if (cell.entry) return { ...s, confirming: cell };
				return copyOnto(s, cell);
			}),
		[]
	);
	const confirmReplace = useCallback(
		() => setState((s) => (s.confirming ? copyOnto(s, s.confirming) : s)),
		[]
	);
	const cancelReplace = useCallback(() => setState((s) => ({ ...s, confirming: null })), []);
	const showDeleted = useCallback(
		(deleted: DeletedEntry) => setState((s) => ({ ...s, deleted })),
		[]
	);
	const dismissDeleted = useCallback(() => setState((s) => ({ ...s, deleted: null })), []);

	const value = useMemo(
		() => ({
			...state,
			isPickingDate: !!state.picking,
			openModal,
			closeModal,
			startDuplicate,
			cancelPicking,
			datePicked,
			confirmReplace,
			cancelReplace,
			showDeleted,
			dismissDeleted,
		}),
		[
			state,
			openModal,
			closeModal,
			startDuplicate,
			cancelPicking,
			datePicked,
			confirmReplace,
			cancelReplace,
			showDeleted,
			dismissDeleted,
		]
	);
	return <ModalContext.Provider value={value}>{children}</ModalContext.Provider>;
}

export function useModal(): ModalValue {
	const value = useContext(ModalContext);
	if (!value) throw new Error("useModal needs a ModalProvider");
	return value;
}
