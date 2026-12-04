/** @type {import('stylelint').Config} */
export default {
	root: true,
	cache: true,
	fix: false,
	extends: ["stylelint-config-standard-scss", "stylelint-config-prettier-scss"],
	plugins: ["stylelint-scss", "stylelint-prettier"],
	overrides: [{ files: ["**/*.scss"], customSyntax: "postcss-scss" }],
	defaultSeverity: "warning",
	rules: {
		"selector-class-pattern": [
			"^([a-z]+[a-z0-9]*)(-[-]?[a-z0-9]*)*$", // BEM: "^([a-zA-Z]*)(__[-a-z]+)?(--[-a-z]+)?$"
			{ message: "Expected class selector to be kebab-case (double hyphens allowed)" },
		],
		"custom-property-pattern": [
			"^([a-z]+[a-z0-9]*)(-[-]?[a-z0-9]+)*$",
			{ message: "Expected custom property name to be kebab-case (double hyphens allowed)" },
		],
		"scss/dollar-variable-pattern": [
			"^([-_]?[a-z]+[a-z0-9]*)(-[-]?[a-z0-9]+)*$",
			{ message: "Expected dollar variable to be kebab-case (double hyphens allowed)" },
		],
		"declaration-empty-line-before": null,
		"custom-property-empty-line-before": null,
		"scss/dollar-variable-empty-line-before": null,
		"scss/double-slash-comment-empty-line-before": null,
		"media-feature-range-notation": null,
		// Added by stylelint 18 standard config; styles are restyled after M4 (ADR 0027), so not fixed here.
		"property-no-deprecated": null,
		"declaration-property-value-keyword-no-deprecated": null,
		"comment-no-empty": null,
		"scss/comment-no-empty": null,
	},
};
