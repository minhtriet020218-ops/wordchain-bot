import { stripMentionsText } from '@microsoft/teams.api';
import { App } from '@microsoft/teams.apps';
import { ConsoleLogger } from '@microsoft/teams.common';
import { loadConfig } from './config';
import { loadDictionary } from './dictionary';
import { GameStore } from './game-store';
import { GameManager } from './manager';
import { DailyScores } from './scores';
import { loadTranslator } from './translate';

/**
 * Điểm khởi động bot trên Microsoft Teams.
 * Thông tin đăng nhập (CLIENT_ID, CLIENT_SECRET, TENANT_ID) được SDK tự đọc từ file .env.
 */

const config = loadConfig();
const dictionary = loadDictionary(config.dictionaryLevel, config.extraWords);
const translator = loadTranslator();
const scores = new DailyScores(config.reset, config.scoresFile);
const games = new GameStore(config.gamesFile);

const app = new App({
  logger: new ConsoleLogger('noi-tu', { level: 'info' }),
  // Socket mode: bot tự mở kết nối ra ngoài tới Teams, không cần URL công khai hay tunnel.
  // Đặt SOCKET_MODE=false để chạy kiểu HTTP truyền thống (endpoint /api/messages).
  ...(config.socketMode ? { socketMode: true } : {}),
});

const manager = new GameManager(dictionary, translator, scores, games, config.game, (conversationId, text) =>
  app.send(conversationId, text),
);

app.on('message', async ({ activity, send, log }) => {
  if (activity.from.role === 'bot') return;

  const botId = activity.recipient.id;
  const mentioned = (activity.entities ?? []).some(
    (e) => e.type === 'mention' && 'mentioned' in e && e.mentioned?.id === botId,
  );
  const text = mentioned ? (stripMentionsText(activity, { accountId: botId }) ?? '') : (activity.text ?? '');

  const reply = manager.handle({
    conversationId: activity.conversation.id,
    isPersonal: activity.conversation.conversationType === 'personal',
    player: {
      id: activity.from.aadObjectId ?? activity.from.id,
      name: activity.from.name ?? 'Ai đó',
    },
    text,
    mentioned,
  });

  if (reply) {
    try {
      await send(reply);
    } catch (err) {
      log.error('Không gửi được câu trả lời', err);
    }
  }
});

// Vừa được thêm vào group / chat: gửi luật chơi và mở game
app.on('install.add', async ({ activity, send }) => {
  await send(manager.onInstall(activity.conversation.id, activity.conversation.conversationType === 'personal'));
});

async function main() {
  await app.start(config.socketMode ? undefined : config.port);
  manager.startDailySchedule();
  app.log.info(
    `Bot nối từ đã chạy (${config.socketMode ? 'socket mode' : `HTTP cổng ${config.port}`}), từ điển ${dictionary.size.toLocaleString('en-US')} từ, ` +
      `tổng kết và mở game mới lúc ${scores.resetTimeLabel()} mỗi ngày`,
  );
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    manager.stopAll();
    app.stop().finally(() => process.exit(0));
  });
}

main().catch((err) => {
  console.error('Không khởi động được bot:', err);
  process.exit(1);
});
