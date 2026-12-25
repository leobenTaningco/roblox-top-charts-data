// ESLint flat config for the Node.js backend (scripts, lib, tests).
// Edge functions under supabase/functions are Deno code and are linted with
// `deno lint` instead (see package.json scripts and CI).
import js from "@eslint/js";

export default [
  {
    ignores: ["node_modules/", "data/", "supabase/"],
  },
  js.configs.recommended,
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: {
        // Node.js runtime globals used by the scripts.
        console: "readonly",
        process: "readonly",
        fetch: "readonly",
        URLSearchParams: "readonly",
      },
    },
    rules: {
      // The scraper intentionally uses `var` for a top-level mutable counter;
      // everything else should prefer const/let.
      "no-var": "error",
      eqeqeq: ["error", "smart"],
      "no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", caughtErrors: "all" },
      ],
    },
  },
  {
    // Test files use node:test globals.
    files: ["test/**/*.js"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly",
      },
    },
  },
];
