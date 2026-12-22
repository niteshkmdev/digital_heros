import type { Scene } from './scene';

/**
 * The editor's state with undo and redo (01 handoff: deleting must be undoable). A gesture such
 * as dragging changes the scene many times but is one undo step: `begin` remembers the scene,
 * `live` updates it freely, `end` keeps one history entry if anything changed.
 */
export type EditorState = { scene: Scene; past: Scene[]; future: Scene[]; selectedId: string | null; gestureBase: Scene | null };

export type EditorAction =
  | { type: 'select'; id: string | null }
  | { type: 'apply'; scene: Scene; select?: string | null }
  | { type: 'begin' }
  | { type: 'live'; scene: Scene }
  | { type: 'end' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; scene: Scene };

export const HISTORY_LIMIT = 100;

export const initialEditor = (scene: Scene): EditorState => ({ scene, past: [], future: [], selectedId: null, gestureBase: null });

const same = (a: Scene, b: Scene) => a === b || JSON.stringify(a) === JSON.stringify(b);
const remember = (past: Scene[], scene: Scene) => [...past, scene].slice(-HISTORY_LIMIT);

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'select':
      return state.selectedId === action.id ? state : { ...state, selectedId: action.id };
    case 'apply': {
      if (same(state.scene, action.scene)) return action.select === undefined ? state : { ...state, selectedId: action.select };
      return { ...state, scene: action.scene, past: remember(state.past, state.scene), future: [], selectedId: action.select === undefined ? state.selectedId : action.select, gestureBase: null };
    }
    case 'begin':
      return state.gestureBase ? state : { ...state, gestureBase: state.scene };
    case 'live':
      return { ...state, scene: action.scene };
    case 'end': {
      if (!state.gestureBase) return state;
      const changed = !same(state.gestureBase, state.scene);
      return { ...state, gestureBase: null, past: changed ? remember(state.past, state.gestureBase) : state.past, future: changed ? [] : state.future };
    }
    case 'undo': {
      // an unfinished gesture is dropped back to where it began
      const base = state.gestureBase ?? null;
      if (base) return { ...state, scene: base, gestureBase: null };
      const prev = state.past.at(-1);
      if (!prev) return state;
      return { ...state, scene: prev, past: state.past.slice(0, -1), future: [state.scene, ...state.future], selectedId: keepSelection(state.selectedId, prev) };
    }
    case 'redo': {
      const next = state.future[0];
      if (!next) return state;
      return { ...state, scene: next, past: remember(state.past, state.scene), future: state.future.slice(1), selectedId: keepSelection(state.selectedId, next) };
    }
    case 'reset':
      return { ...initialEditor(action.scene) };
  }
}

/** After undo or redo the selected element may no longer exist. */
const keepSelection = (id: string | null, scene: Scene) => (id && scene.elements.some((e) => e.id === id) ? id : null);
