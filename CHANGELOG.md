# Changelog

Every change that matters to someone using POP UI, newest first. Until 1.0 a minor version may break things; each break is written here with what to change.

## Unreleased

### Added

- The repository's rules: the MIT licence, the terms for the name and the mark, how to contribute (sign-off, the definition of done, the rule for agents), how to report a security problem, the code of conduct, and AGENTS.md.
- The guard, run by CI from the base commit and by a pre-commit hook: it refuses packages of POP's private repository, shader source (GLSL, WGSL, HLSL), pictures, films and archives outside `docs/pictures/` (by name, by their first bytes, or as `data:` addresses), binary data, environment files and secrets, symbolic links and submodules. With its tests.
- CI (the guard over every file and over a pull request's changes, the sign-off of every commit, the type check, the tests), issue forms and a pull-request template.
- The roadmap of releases 0.0 to 1.0.

No code of the design system yet: it begins next.
