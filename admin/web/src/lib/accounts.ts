const METHODS: Record<string, string> = {
  password: "Password",
  google: "Google",
  github: "GitHub",
  microsoft: "Microsoft",
};

// An account's ways to sign in, as people write them: "Password, GitHub".
export function formatSignInMethods(methods: readonly string[]) {
  return methods.map((method) => METHODS[method] ?? method.charAt(0).toUpperCase() + method.slice(1)).join(", ");
}
