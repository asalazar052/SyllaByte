// TypeScript 6 checks side-effect imports; Metro handles stylesheet loading.
declare module '*.css';
declare module '*.module.css' {
	const classes: Readonly<Record<string, string>>;
	export default classes;
}
