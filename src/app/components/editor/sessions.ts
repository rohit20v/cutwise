/** Game sessions for the editor: playtesting a draft and playing a verified custom level. */
import type { Nav } from '../../App';
import { authorResult, editorState, findLevel, playableDef, putLevel, recordBest, saveDraft, type Working } from '../../../game/editor/store';
import { toLevelDef } from '../../../game/editor/model';
import { verifyPlaytest } from '../../../game/editor/solution';

export function backToEditor(nav: Nav, view: 'draw' | 'levels') {
  editorState.view = view;
  nav.editor();
}

/** Play the draft. Solving it records the author's solution and verifies it with the real rules. */
export function playtest(nav: Nav, draft: Working) {
  const def = (d: Working) => toLevelDef({ id: 'playtest', name: d.name, material: d.material, plank: d.plank.pts, target: d.target.pts, parCuts: d.parCuts || 1, solution: d.solution });
  const level = def({ ...draft, parCuts: 0, solution: [] });
  nav.startGame({
    level,
    label: 'Playtest',
    session: {
      mode: 'custom',
      hints: false,
      complete: (engine) => {
        const v = verifyPlaytest(level, engine.actionLog);
        let result = engine.result!;
        if (v.ok) {
          const next: Working = { ...draft, verified: true, parCuts: v.parCuts, solution: v.solution, notice: null };
          if (!saveDraft(next)) next.notice = 'Verified, but the level could not be saved (library full or storage unavailable).';
          editorState.draft = next;
          result = authorResult(def(next)) ?? result;
        } else {
          editorState.draft = { ...draft, verified: false, parCuts: 0, solution: [], notice: v.reason };
        }
        return { result, newBest: false, previousBest: 0, rewards: null };
      },
      next: null,
      replay: () => playtest(nav, draft),
      exit: { label: 'Back to editor', run: () => backToEditor(nav, 'draw') },
    },
  });
}

/** Play a saved level; false when its stored solution does not check out (it is demoted to a draft). */
export function playSaved(nav: Nav, id: string): boolean {
  const saved = findLevel(id);
  if (!saved) return false;
  const level = playableDef(saved);
  if (!level) {
    putLevel({ ...saved, verified: false, parCuts: 0, solution: [] });
    return false;
  }
  nav.startGame({
    level,
    label: 'My level',
    session: {
      mode: 'custom',
      hints: false,
      complete: (engine) => {
        const result = engine.result!;
        return { result, ...recordBest(id, result.score), rewards: null };
      },
      next: null,
      replay: () => playSaved(nav, id),
      exit: { label: 'My levels', run: () => backToEditor(nav, 'levels') },
    },
  });
  return true;
}
