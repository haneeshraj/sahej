/** Project items Sahaj made along the way (null solids), and tidying them away. */

/**
 * Remove a solid no composition uses any more, then the folder it was in if that is now an empty
 * "Solids" folder (After Effects makes one for the first null or solid of a project).
 */
export function removeUnusedSolid(item: AVItem | null): void {
  if (!item || item.usedIn.length !== 0) return;
  const folder = item.parentFolder;
  item.remove();
  if (folder && folder !== app.project.rootFolder && folder.name === 'Solids' && folder.numItems === 0) folder.remove();
}
