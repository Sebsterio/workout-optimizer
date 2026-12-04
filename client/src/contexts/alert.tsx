// The alert (the banner at the top of the app). One message at a time; a new one replaces the old one. Replaces the
// Redux `error` slice.
import { isApiError } from "@/api/call.ts";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";

interface AlertValue {
	message: string;
	showAlert: (message: string) => void;
	clearAlert: () => void;
}

const AlertContext = createContext<AlertValue | null>(null);

/** The text of a failure: the server's message for an ApiError, otherwise the error's own. */
export function errorMessage(error: unknown): string {
	if (isApiError(error)) return error.body?.error?.message ?? error.message;
	if (error instanceof Error) return error.message || "UNKNOWN_ERROR";
	return String(error) || "UNKNOWN_ERROR";
}

export function AlertProvider({ children }: { children: ReactNode }) {
	const [message, setMessage] = useState("");
	const showAlert = useCallback((next: string) => setMessage(next), []);
	const clearAlert = useCallback(() => setMessage(""), []);
	const value = useMemo(
		() => ({ message, showAlert, clearAlert }),
		[message, showAlert, clearAlert]
	);
	return <AlertContext.Provider value={value}>{children}</AlertContext.Provider>;
}

export function useAlert(): AlertValue {
	const value = useContext(AlertContext);
	if (!value) throw new Error("useAlert needs an AlertProvider");
	return value;
}

/** Runs a data-layer write and shows its failure as an alert; the caller doesn't wait for it. */
export function useReport(): (work: () => Promise<unknown>) => void {
	const { showAlert } = useAlert();
	return useCallback(
		(work) => {
			work().catch((error: unknown) => showAlert(errorMessage(error)));
		},
		[showAlert]
	);
}
