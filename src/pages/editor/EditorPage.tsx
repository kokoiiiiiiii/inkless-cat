import { WorkspaceStorageBanner } from '@features/editor-shell';

import { EditorPageShell } from './ui/EditorPageShell';

function EditorPage() {
  return (
    <>
      <WorkspaceStorageBanner />
      <EditorPageShell />
    </>
  );
}

export default EditorPage;
export { EditorPage };
