/**
 * Full page load to a path. Used after logout so no data of the previous user
 * stays in memory (shared computers). A separate module so tests can replace it.
 */
export function hardNavigate(path: string): void {
    window.location.assign(path);
}
