import { App } from './app/app';

const root = document.getElementById('game');
if (!root) throw new Error('#game element missing');
const app = new App(root);
app.start();
// handle for inspecting the app (and app.game, the flight) from the browser console
if (import.meta.env.DEV) (window as unknown as { app: App }).app = app;
