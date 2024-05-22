import { createContext, useContext } from "react";

import { deepMerge } from "utils/object";
import { useLocalState } from "utils/storage";

import { generatePalette } from "./palette";
import { getDefaultSchemeId, getScheme } from "./scheme";

// ----------------------------------------------------------------------------

const createCssVars = (palette, gradient) => ({
	"--scheme--base": palette.base.color,
	"--image--base": gradient,
});

const getDefaultMode = () => "";

// ----------------------------------------------------------------------------

const MODE_STORAGE_KEY = "mode";
const THEME_STORAGE_KEY = "theme";

const useThemeState = () => {
	const [mode, setMode] = useLocalState(MODE_STORAGE_KEY, getDefaultMode());
	const [themeId, setThemeId] = useLocalState(THEME_STORAGE_KEY, getDefaultSchemeId());

	const { seed, background, ...scheme } = getScheme(themeId);
	const baseHex = Array.isArray(seed) ? seed[0] : seed;
	const palette = generatePalette(baseHex, scheme);
	const _palett = deepMerge(palette, scheme);
	const cssVars = createCssVars(palette, background);

	// useEffect(() => {
	//   const savedThemeLocal = localStorage.getItem("globalTheme");
	//   if (!!savedThemeLocal) setTheme(savedThemeLocal);
	// }, []);

	// useEffect(() => {
	//   localStorage.setItem("globalTheme", theme);
	// }, [theme]);

	return {
		...{ scheme: { seed, background, ...scheme }, palette, cssVars },
		...{ mode, setMode, id: themeId, setId: setThemeId, name: scheme.name },
	};
};

// ----------------------------------------------------------------------------

const initialContext = {};
const ThemeContext = createContext(initialContext);
ThemeContext.displayName = "ThemeContext";

// const setCssVars = (palette, gradient) => {
// 	document.documentElement.style.setProperty("--cell-size", cellSize + "px");
//  document.body.classList.add("dark-mode");
// }

export const ThemeProvider = (props) => {
	return <ThemeContext.Provider value={useThemeState()} {...props} />;
	// <div className={`mode--${mode}`}>
	// 	{children}
	// </div>
};

export const useThemeContext = () => {
	const context = useContext(ThemeContext);
	if (context === initialContext)
		throw new Error("useThemeContext must be used within ThemeContextProvider");
	return context;
};
