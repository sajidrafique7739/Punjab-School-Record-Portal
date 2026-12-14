Punjab School Record Portal - Build Error Fix Patch

This patch addresses the TypeScript errors recorded in GitHub Actions run #24:
- Firestore nullable references in guarded code paths
- unused SyncControl parameter
- unused Notifications icon import
- unused uploaded result in OperationsModule
- Vite React plugin invocation (react())

This is ONLY a build-fix patch, not a complete Spark compatibility conversion.
It does not remove Cloud Functions dependencies or change security rules.
Do not deploy Functions on Firebase Spark. Review and apply these files over the matching project paths.
Build has NOT been verified locally because npm dependency installation timed out in this environment.
