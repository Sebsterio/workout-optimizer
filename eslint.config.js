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
			// #34 / ADR 0023: a RegExp built from a variable is how user input became a pattern. Only a literal string is allowed.
			"no-restricted-syntax": [
				"error",
				{
					selector: "NewExpression[callee.name='RegExp'][arguments.0.type!='Literal']",
					message: "new RegExp(x) with a non-literal pattern is forbidden (#34, ADR 0023).",
				},
				{
					selector: "CallExpression[callee.name='RegExp'][arguments.0.type!='Literal']",
					message: "RegExp(x) with a non-literal pattern is forbidden (#34, ADR 0023).",
				},
				{
					selector: "Property[key.name='$regex'][value.type!='Literal'], Property[key.value='$regex'][value.type!='Literal']",
					message: "A MongoDB $regex built from a variable is forbidden (#34, ADR 0023).",
				},
			],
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
