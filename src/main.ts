import { Game } from './core/game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const game = new Game(canvas);
// QA/debug handle
(window as unknown as Record<string, unknown>).__game = game;
game.start();