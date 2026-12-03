// The app's Input component renders a label that is NOT associated with its control (the label's htmlFor is never
// set), so getByLabel finds nothing. Find the control through the wrapper that holds both.
export function labelledInput(scope, label) {
	return scope
		.locator(".input")
		.filter({ has: (scope.page ? scope.page() : scope).locator("label", { hasText: new RegExp(`^${label}$`) }) })
		.locator("input, textarea");
}
