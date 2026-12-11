import './config/env.js';
import { MessagePipeline } from './core/pipeline.js';
import { BotStateStore } from './services/botStateStore.js';
import { openDatabase } from './services/database.js';
import { EmailService } from './services/emailService.js';
import { importLegacyEnv } from './services/legacyImport.js';
import { logger } from './services/logger.js';
import { OutboxSender } from './services/outboxSender.js';
import { OutboxStore } from './services/outboxStore.js';
import { SettingsStore } from './services/settingsStore.js';
import { StatsStore } from './services/statsStore.js';
import { WhatsAppClient } from './whatsapp/client.js';
import { paths } from './config/paths.js';
import { RecentMessagesStore } from './services/recentMessagesStore.js';
import { AiChecker } from './services/aiChecker.js';
import { AiReviewer } from './services/aiReviewer.js';
import { startServer } from './server/server.js';
import { bus } from './core/eventBus.js';
import { onShellMessage, sendToShell } from './desktop/bridge.js';
import { SecretBox } from './services/secretBox.js';
import { upgradeTemplateProfiles } from './profiles/templates.js';
import { env, isDesktopApp } from './config/env.js';

process.on('uncaughtException', (error) => {
  logger.error({ error }, 'uncaught exception');
});

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'unhandled rejection');
});

const db = openDatabase();
// The desktop app passes a key protected by the operating system.
const settings = new SettingsStore(db, SecretBox.fromBase64(process.env.APP_SECRET_KEY));
// The one-time .env import is for the original command-line setup only.
if (!isDesktopApp) {
  importLegacyEnv(settings);
}
const upgradedProfiles = upgradeTemplateProfiles(settings);
if (upgradedProfiles.length > 0) {
  logger.info({ profiles: upgradedProfiles }, 'alerts updated to the latest Job vacancies word lists');
}
const encrypted = settings.encryptStoredSecrets();
if (encrypted > 0) {
  logger.info({ count: encrypted }, 'saved secrets encrypted');
}

const statsStore = new StatsStore(db);
const outboxStore = new OutboxStore(db);
const botStateStore = new BotStateStore(db);
const emailService = new EmailService(() => settings.getEmailSettings());
const aiChecker = new AiChecker(() => settings.getAiSettings());
const aiReviewer = new AiReviewer(outboxStore, settings, aiChecker);
// Created before the sender because the sender delivers WhatsApp alerts
// through it; the client gets the sender afterwards (for catch-up drains).
const whatsappRef: { client?: WhatsAppClient } = {};
const outboxSender = new OutboxSender(outboxStore, emailService, statsStore, undefined, {
  reviewer: aiReviewer,
  wantsEmail: (profileId) => settings.getProfile(profileId)?.alerts.email ?? true,
  whatsapp: {
    wants: (profileId) => settings.getProfile(profileId)?.alerts.whatsappSelf ?? false,
    isReady: () => whatsappRef.client?.canSendAlerts() ?? false,
    send: async (text) => {
      if (!whatsappRef.client) {
        throw new Error('WhatsApp is not started yet');
      }
      await whatsappRef.client.sendAlertText(text);
    },
  },
});
const recentMessages = new RecentMessagesStore(db);

new MessagePipeline({
  settings,
  statsStore,
  outboxStore,
  outboxSender,
  recentMessages,
  aiReady: () => aiChecker.isConfigured(),
}).start();
void outboxSender.drain();
outboxSender.startPeriodicDrain();

logger.info(
  {
    profiles: settings.listProfiles().map((profile) => profile.name),
    sources: settings.listSources().length,
    emailConfigured: emailService.isConfigured(),
    aiConfigured: aiChecker.isConfigured(),
  },
  'configuration loaded',
);

const shutdown = (): void => {
  botStateStore.setNumber('last_online_at', Date.now());
  db.close();
  logger.info('bot shutdown recorded');
  process.exit(0);
};

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
onShellMessage((message) => {
  if (message.type === 'shutdown') {
    shutdown();
  }
});
bus.on('alert.ready', (alert) => sendToShell({ type: 'alert', ...alert }));

const client = new WhatsAppClient({ settings, stateStore: botStateStore, outboxStore, outboxSender });
whatsappRef.client = client;

startServer({
  settings,
  statsStore,
  outboxStore,
  recentMessages,
  whatsapp: client,
  sendTestEmail: (emailSettings) =>
    new EmailService(() => emailSettings).sendAlert({
      messageId: `test-${Date.now()}`,
      profileId: 'test',
      profileName: 'Test',
      sourceJid: 'test',
      sourceName: 'Test email',
      sourceType: 'GROUP',
      sender: 'test',
      rawText: 'Your email alerts are working. Matching WhatsApp messages will arrive like this.',
      matchedKeywords: [],
      score: 0,
      timestamp: new Date(),
      origin: 'live',
    }),
  aiChecker,
  webRoot: paths.webStatic,
}, env.DASHBOARD_PORT, {
  onListening: (port) => sendToShell({ type: 'ready', port }),
  onError: (error) => sendToShell({ type: 'fatal', message: error.message }),
});

void client.start().catch((error: unknown) => {
  logger.error({ error }, 'failed to start whatsapp client');
  process.exitCode = 1;
});
