// dotenv 8's typings don't resolve under nodenext (its package.json "exports" has no "types"). Only what server.ts uses.
declare module "dotenv" {
	const dotenv: { config(options?: { path?: string }): unknown };
	export default dotenv;
}
