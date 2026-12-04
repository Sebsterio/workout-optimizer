// The signed-in user and the account actions (Better Auth, ADR 0024). The user comes from the session cookie
// (`getSession`), never from the local database. The local data (ADR 0022) and the account meet here: signing in or up
// pushes what is on the device and pulls the account's data, and signing out or deleting the account clears the device.
import * as authApi from "@/api/auth.ts";
import type { SessionUser } from "@/api/auth.ts";
import { isApiError } from "@/api/call.ts";
import { clearLocalData, dropPristineDefaults, enqueueAll } from "@/data/local-data.ts";
import { countPending, getMode, setMode } from "@/data/meta.ts";
import { ensureStarter } from "@/data/programs.ts";
import { syncNow } from "@/sync/sync-service.ts";
import {
	createContext,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { ReactNode } from "react";

interface AuthValue {
	user: SessionUser | null;
	/** True until the first session lookup has finished. */
	isLoading: boolean;
	/** Current answer without waiting for a render (the sync service asks at every trigger). Stable. */
	isSignedIn: () => boolean;
	/** Looks the session up again (after the sync service met a 401). Stable. */
	refresh: () => Promise<void>;
	signIn: (credentials: { email: string; password: string }) => Promise<void>;
	signUp: (details: { name: string; email: string; password: string }) => Promise<void>;
	/** Resolves false when the user chose to keep their unsent changes (nothing was done). Throws when the server
	 * couldn't be reached. */
	signOut: () => Promise<boolean>;
	deleteAccount: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

/**
 * The device's data meets the account's: what is only defaults on this device is dropped (it would otherwise win by
 * being newer), everything else is queued for the server, then the first sync runs; the starter program comes back
 * when the account has no program.
 */
async function joinAccount() {
	await dropPristineDefaults();
	await enqueueAll();
	await setMode("account");
	await syncNow();
	await ensureStarter();
}

export function AuthProvider({ children }: { children: ReactNode }) {
	const [user, setUser] = useState<SessionUser | null>(null);
	const [isLoading, setIsLoading] = useState(true);
	const userRef = useRef<SessionUser | null>(null);

	const setSessionUser = useCallback((next: SessionUser | null) => {
		userRef.current = next;
		setUser(next);
	}, []);
	const isSignedIn = useCallback(() => userRef.current !== null, []);

	const refresh = useCallback(async () => {
		try {
			setSessionUser(await authApi.getSession());
		} catch {
			// Offline or the server is down: keep what we have.
		}
	}, [setSessionUser]);

	// The first lookup. A session without account mode (the database was cleared, the browser dropped it) joins the
	// account like a sign-in.
	useEffect(() => {
		let cancelled = false;
		(async () => {
			try {
				const session = await authApi.getSession();
				if (cancelled) return;
				setSessionUser(session);
				setIsLoading(false);
				if (session && (await getMode()) !== "account") await joinAccount();
				else if (session) await syncNow();
			} catch {
				if (!cancelled) setIsLoading(false);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [setSessionUser]);

	const signIn = useCallback<AuthValue["signIn"]>(
		async (credentials) => {
			setSessionUser(await authApi.signIn(credentials));
			await joinAccount();
		},
		[setSessionUser]
	);

	const signUp = useCallback<AuthValue["signUp"]>(
		async (details) => {
			setSessionUser(await authApi.signUp(details));
			await joinAccount();
		},
		[setSessionUser]
	);

	// Tries to send what is unsent first and asks before dropping what can't be sent. The session cookie is httpOnly, so
	// only the server can end it: if signing out fails (offline, server down) the user stays signed in and sees an
	// error, rather than looking signed out while the next load would sign them back in (#36). A 401 means there's no
	// session to end (it expired).
	const signOut = useCallback(async () => {
		if (userRef.current) {
			await syncNow();
			const unsent = await countPending();
			if (
				unsent > 0 &&
				!window.confirm(
					`${unsent} ${unsent === 1 ? "change hasn't" : "changes haven't"} been sent and will be lost. Log out anyway?`
				)
			)
				return false;
			try {
				await authApi.signOut();
			} catch (error) {
				if (!(isApiError(error) && error.status === 401))
					throw new Error("Couldn't sign out. Check your connection and try again.", {
						cause: error,
					});
			}
		}
		setSessionUser(null);
		await clearLocalData();
		return true;
	}, [setSessionUser]);

	// The server checks the password, then deletes the account, its data and its sessions; on failure nothing is
	// deleted. Only the device's data is left to clear.
	const deleteAccount = useCallback(
		async (password: string) => {
			await authApi.deleteAccount(password);
			setSessionUser(null);
			await clearLocalData();
		},
		[setSessionUser]
	);

	const value = useMemo(
		() => ({ user, isLoading, isSignedIn, refresh, signIn, signUp, signOut, deleteAccount }),
		[user, isLoading, isSignedIn, refresh, signIn, signUp, signOut, deleteAccount]
	);
	return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
	const value = useContext(AuthContext);
	if (!value) throw new Error("useAuth needs an AuthProvider");
	return value;
}
