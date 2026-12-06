/** The main Sahaj panel. */
import './styles/sahaj.css';
import { render } from 'preact';
import { App } from './app/App.tsx';
import { followTheme } from './theme.ts';
import { watchContext } from './state/context.ts';
import { listenForNavigation } from './app/nav.ts';
import { syncFeatureState } from './state/feature-state.ts';
import { tool } from './app/registry.ts';

followTheme();
syncFeatureState();
listenForNavigation((id) => tool(id)?.category);
render(<App />, document.getElementById('app')!);
watchContext();
