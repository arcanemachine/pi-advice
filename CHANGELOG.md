# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.14] - 2026-12-28

### Changed

- Trim reconsideration and continuation prompts to reduce injected prompt size.

## [0.1.13] - 2026-12-21

### Fixed

- Tool-free reconsideration now hides tools only for the review request instead
  of changing the session's persisted active tool set. This prevents tools from
  being lost after aborted reviews, reloads, or tree navigation. Active
  model/thinking state is also restored on reload shutdown while the automatic
  advice schedule is preserved.

## [0.1.12] - 2026-09-10

### Changed

- Reorganized the README around installation, quick start, commands, and
  troubleshooting.

## [0.1.11] - 2026-09-10

### Changed

- Clarified that reconsideration may conclude no material improvement is needed
  without manufacturing criticism or next actions.

## [0.1.10] - 2026-09-10

### Added

- Added `-t` as an alias for `--tools` and `-s` as an alias for `--stop` on
  `/advise` and `/advise-every`.

## [0.1.9] - 2026-09-07

### Added

- Added `--stop` to `/advise` and `/advise-every` to provide advice without
  queuing continuation; cycle options can be chained in either order.

## [0.1.8] - 2026-09-06

### Changed

- Include the gallery logo in the published package.

## [0.1.7] - 2026-09-05

### Changed

- Include extra `/advise` context in the queued advice notification.

## [0.1.6] - 2026-09-03

### Changed

- Consolidated persistent configuration into the `pi-advice` namespace in Pi's
  global or trusted-project `settings.json`; standalone `pi-advice.json` files
  are no longer read.

## [0.1.5] - 2026-08-31

### Added

- `/advise` now notifies when a reconsideration request is queued.

### Fixed

- Removed the duplicated `Error:` prefix from advice failure notifications.

## [0.1.4] - 2026-08-30

### Fixed

- Updated the advice cancellation notification to use advice terminology.

## [0.1.3] - 2026-08-30

### Changed

- Command descriptions now state that trailing text sets focus and `--tools`
  enables investigation.
- Renamed public commands from `/advice` and `/advice-every` to `/advise` and
  `/advise-every`.
- Reframed reconsideration as the assistant's own fresh realization and hidden
  continuation from that realization.
- Replaced visible control prompts with hidden custom messages.
- Shows `Advising...` as Pi's only advising signal while reconsideration is
  actively streaming, including authorized advisor tool investigation.
- Documented support for default `steeringMode: "one-at-a-time"` only.

### Fixed

- Deferred automatic cycles now saturate only after their configured interval.
- Activation rechecks pending steering before queueing reconsideration.
- Model-switch exceptions and restoration failures fail closed: no continuation
  is sent after unsuccessful restoration, and automatic advice is disabled.
- Tool-free cycles no longer remain in a tool loop after `toolUse`.
- Configuration validation now validates each source before merging and reports
  malformed files and invalid fields without throwing.
- Process-global schedule validation rejects malformed persisted state.
- Cancelling advice before it starts now restores the original state and clears the active cycle.

## [0.1.2]

### Changed

- Use smaller logo

## [0.1.1]

### Changed

- Document the parent Pi extensions project and npm installation.

## [0.1.0] - 2026-07-19

### Added

- Initial model reconsideration cycle with configuration, periodic cadence,
  autocomplete, and reload-local scheduling.
