import { SimultaneousChessGame } from '../game_rules/simultaneous-chess.js';
import { LocalGameController } from './game-controller.js';
import { ChessView } from './chess-view.js';
import { RemoteChessGame, roomRequest } from './remote-game.js';
const view = new ChessView(document);
let controller, remote;
const get = (id) => document.getElementById(id);
function preferredLock() { try { return sessionStorage.getItem('nrc.requireLock') !== 'false'; } catch { return true; } }
view.bind(Object.fromEntries(['selectSquare','clearSelection','undo','flip','newGame','lockMove','pass','setRequireLock'].map((method) => [method, (...args) => {
  const result = controller[method](...args);
  if (method === 'setRequireLock') try { sessionStorage.setItem('nrc.requireLock', String(Boolean(args[0]))); } catch {}
  return result;
}])));
function localGame() {
  remote?.stop(); remote = null;
  controller = new LocalGameController(new SimultaneousChessGame(), view, {requireLock:preferredLock()});
  controller.render();
  get('network-session').hidden = true;
  get('network-forms').hidden = false;
  get('play-mode-name').textContent = 'Local play';
  get('mode-title').textContent = 'Pass & play';
  get('network-status').textContent = 'Same Wi-Fi or LAN: open the host’s network address on the second computer.';
}
function forgetSession() { try { sessionStorage.removeItem('nrc.room'); } catch {} }
function enterRoom(session, state) {
  const requireLock = get('require-lock').checked;
  remote?.stop();
  remote = new RemoteChessGame(session, state);
  controller = new LocalGameController(remote, view, {requireLock});
  remote.onChange = (message) => controller.render(message);
  controller.render(); remote.start();
  try { sessionStorage.setItem('nrc.room', JSON.stringify(session)); } catch {}
  get('network-session').hidden = false;
  get('network-forms').hidden = true;
  get('play-mode-name').textContent = 'Network play';
  get('mode-title').textContent = 'Network match';
  get('room-details').textContent = `Room ${session.code} · You play ${state.playerColor}`;
  get('network-status').textContent = 'Both players choose independently. Create another room for a rematch. Rooms last while the host stays running.';
}
async function lobbyAction(action) {
  get('create-room').disabled = true; get('join-room').disabled = true;
  try { await action(); } catch (error) { get('network-status').textContent = error.message; }
  finally { get('create-room').disabled = false; get('join-room').disabled = false; }
}
get('create-room').addEventListener('click', () => void lobbyAction(async () => {
  const result = await roomRequest('/api/rooms', {data:{}});
  enterRoom({code:result.code, token:result.token}, result.state);
}));
get('join-form').addEventListener('submit', (event) => {
  event.preventDefault();
  void lobbyAction(async () => {
    const code = get('room-code').value.trim().toUpperCase();
    if (!/^[A-F0-9]{8}$/.test(code)) throw new Error('Enter the eight-character room code.');
    const result = await roomRequest(`/api/rooms/${code}/join`, {data:{}});
    enterRoom({code:result.code, token:result.token}, result.state);
  });
});
get('leave-room').addEventListener('click', () => { forgetSession(); localGame(); });
localGame();
try {
  const session = JSON.parse(sessionStorage.getItem('nrc.room'));
  if (session?.code && session?.token) {
    const state = await roomRequest(`/api/rooms/${session.code}/state`, {token:session.token});
    enterRoom(session, state);
  }
} catch { forgetSession(); }
