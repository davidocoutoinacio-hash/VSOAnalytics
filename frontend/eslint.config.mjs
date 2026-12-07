import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Flags the standard "fetch on mount" pattern (useEffect calling an async loader that
      // eventually setStates) as if it were a synchronous setState-in-effect footgun. It isn't:
      // the setState happens after an await, not synchronously during the effect's execution, so
      // there's no cascading-render risk. Used throughout this app's client-side data fetching
      // (see lib/useKpiResultados.ts and every admin page) instead of a fetch library.
      "react-hooks/set-state-in-effect": "off",
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
