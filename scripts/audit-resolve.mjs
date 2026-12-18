// Resolve the application’s extensionless TypeScript imports in Node 24.
import { registerHooks } from "node:module";
registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) {
      if (specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier))
        {
          try { return next(specifier + ".ts", context); }
          catch { return next(specifier + "/index.ts", context); }
        }
      throw error;
    }
  }
});
