# Interaction patterns (Phase 2, spec 6.3)

These are the rules every page follows from Phase 4 on. Each rule names the primitive in `src/components/ui/` that implements it.

| Situation | Rule | Primitive |
| --- | --- | --- |
| Destructive action (delete, leave, cancel event, remove member, block) | Always confirm in an in-app dialog that names the object and the consequence ("Delete 'Friday drinks'? Guests will be notified."). Confirm button uses the danger style and a verb, not "OK". Never `window.confirm()` (CODE-010: still used in communities, go-together, ev-manage, soc-stories, admin/sources). Reversible actions (unsave, unlike) do not confirm; they show an Undo toast instead. | `useConfirm()` / `ConfirmDialog`, `useToast()` |
| Forms | Every control has a visible `<label>`. Validate on submit and on blur after the first submit; show the message under the field (`aria-invalid`, `aria-describedby`), focus the first invalid field, keep the user's input. Required fields marked `*` with "Required" in the error. Server errors map to the field when possible, else a banner above the submit button. | `Input`, `Textarea`, `Select`, `Switch`, `FormField`, `FormCheckbox` |
| Success feedback | Every write gives feedback within 100ms: optimistic UI for likes, saves, RSVPs; a toast for actions whose result is not visible ("Event published", "Link copied"). Navigation after create goes to the created thing. | `useToast()` |
| Async progress | Buttons that submit show `loading` (spinner, `aria-busy`, disabled) and keep their width. Lists show skeletons that match the final layout for the first load, and an inline spinner for "load more". Never block the whole page. | `Button loading`, `Skeleton`, `PostSkeleton`, `ListSkeleton` |
| Empty screens | Say what is empty, why, and what to do next, with one primary action ("No events in Nantes this week. Try another date or browse worldwide."). | `EmptyState` |
| Errors | Plain language, what happened and how to recover; always a retry for loads; never a raw error string or stack. Network failures keep previously loaded data visible. | `ErrorState`, toast `error` tone |
| Navigation | Active destination is marked (`aria-current="page"`) in every nav. Back returns to the previous scroll position. Menus and dialogs close on Escape and outside click and return focus to their trigger. Icon-only controls always have an accessible name. | `Tabs`, `Dropdown`, `Modal`, `IconButton` (label required) |
| Touch | Primary controls at least 44x44px on touch layouts; at least 8px between adjacent targets. | `--tap-min` token |
| Theme | Light and dark on every page; default follows the system; toggle in the account menu, the drawer and Settings > Appearance (all stay in sync). | `ThemeToggle`, tokens |
| Gates | Signed-out visitors can browse; acting opens the sign-up gate with the intended action named ("Sign up to RSVP"), and the action resumes after sign-up. | `GateButton` (auth-gate) |
