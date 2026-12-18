# Admins edit version built-in attributes: decisions

Goal: admins can fix a version's built-in attributes (fps, frame range, handles, resolution…) in the Products table, details panel and Lists, after one warning. Everyone else keeps them read-only (#1504, #2702).
Out of scope: backend changes (the API already accepts the write), per-attribute or per-project settings, changing which attributes count as built-in.
Constraints: the backend doesn't protect built-in values; the lock and the warning are frontend only.

## Decided up front
- D1: only admins can edit them. Rejected: admins and managers, although the backend lets managers write too, because the issue asks for admins and the values describe published data.
- D2: one warning per edit batch (single cell, multi-cell, paste, clear, details panel change), naming how many versions and which attributes. Cancel sends nothing.
- D3: undo and redo of a confirmed edit don't ask again.
- D4: on Lists, pushing list values to the versions works for built-in attributes too, behind the same warning. Lists in list-values mode write the list items, not the versions, so they never warn.

## Slices
- [ ] 1. Admin edits fps in the Products table, details panel and Lists after the warning; non-admins see no change.

## Decided during implementation
- 2026-12-18: the warning lives where every table edit passes (cell editing), so typing, multi-cell, paste and clear share it. On Lists it asks per attribute whether the edit goes to the version or to the list item, since one view can do both (compare columns).
- 2026-12-18: cancelling "apply list values to versions" shows the module's error toast ("Cancelled, the versions were not changed"); the list values module has no quiet cancel.
- 2026-12-18 (review): paste asks before it writes anything, so Cancel also drops the links and subtasks of the same paste. The warning comes after validation, so an invalid value never asks. A second request while the warning is open counts as cancelled.
- 2026-12-18 (review): known gap, not fixed here: undo of a version attribute on Products does nothing, because versions have no `ownAttrib` and undo goes through inherit. Separate fix.

## Open questions
