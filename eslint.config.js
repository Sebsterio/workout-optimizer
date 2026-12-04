import js from "@eslint/js";
import prettierRecommended from "eslint-plugin-prettier/recommended";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

const unusedVarsOptions = {
	argsIgnorePattern: "^_",
	varsIgnorePattern: "^_",
	caughtErrorsIgnorePattern: "^_",
};

export default defineConfig([
	globalIgnores([
		"**/node_modules/**",
		"client/dist/**",
		"client/build/**",
		"playwright-report/**",
		"test-results/**",
		".claude/**",
		".github/**",
		"coverage/**",
	]),

	{
		files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
		extends: [js.configs.recommended],
		linterOptions: { reportUnusedDisableDirectives: "error" },
		rules: {
			"no-sequences": "off",
			"no-unused-vars": ["warn", unusedVarsOptions],
		},
	},

	{
		files: ["**/*.{ts,tsx}"],
		extends: [tseslint.configs.recommended],
		rules: {
			"no-unused-vars": "off",
			"@typescript-eslint/no-unused-vars": ["warn", unusedVarsOptions],
		},
	},

	{
		files: ["client/**/*.{js,jsx,ts,tsx}"],
		extends: [prettierRecommended],
		languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
		plugins: { "react-hooks": reactHooks },
		rules: {
			"react-hooks/rules-of-hooks": "error",
			"react-hooks/exhaustive-deps": "warn",
			"prettier/prettier": "warn",
		},
	},

	// Node globals everywhere except the browser code, where `process`, `require` or `__dirname` would throw at run time.
	{
		files: ["**/*.{js,jsx,mjs,cjs,ts,tsx}"],
		ignores: ["client/src/**"],
		languageOptions: { globals: globals.node },
	},

	{
		files: ["client/src/**"],
		languageOptions: { globals: globals.browser },
	},

	{
		files: ["client/test/**", "test/api/**", "**/*.test.{js,jsx,ts,tsx}"],
		languageOptions: { globals: globals.vitest },
	},
]);
