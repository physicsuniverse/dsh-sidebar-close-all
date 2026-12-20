/**
 * Host half of dsh-sidebar-close-all.
 *
 * This bundle is UI-only. Its Host row is a passive carrier that brings the
 * package's `dsh.client` entry into the Web boot graph; it injects no
 * services, registers no routes and touches no files. The complete behaviour
 * is the right-sidebar action in `client.js`:
 *
 *   close every open page of the on-screen session, then fold the sidebar.
 *
 * There is no workspace search here: DeepSeek Harness already ships file
 * search in the Files tab.
 */

/** Cordis function-plugin name. */
export const name = 'dsh-sidebar-close-all'

/** Nothing to inject: the Host side only carries the browser row. */
export const inject = []

/** Passive Host body. */
export function apply() {}
