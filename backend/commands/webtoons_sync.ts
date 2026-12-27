import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { syncCatalogue, wasRecentlySynced } from '#services/catalogue_sync'
import { purgeExpiredSignups } from '#services/signup_requests'
import { readingAlert } from '#services/reading_alert'
import { syncSummary } from '#services/sync_summary'

/** Le workflow envoie sur Discord tout ce qui suit cette ligne. */
const SUMMARY_MARKER = '=== BILAN ==='
/**
 * Puis tout ce qui suit celle-ci, dans un second message. Le workflow n'ecrit
 * pas cette partie dans son journal, qui est public : ce sont des lectures.
 */
const READING_MARKER = '=== LECTURES ==='

/** Releve deja fait cette nuit : le workflow n'envoie rien. */
const SKIPPED_MARKER = '=== DEJA FAIT ==='

/**
 * node ace webtoons:sync [--dry-run] [--if-due]
 *
 * Complete les fiches et releve les derniers chapitres (regles detaillees
 * dans services/catalogue_sync.ts). Code de sortie 1 si toutes les fiches
 * ont echoue : les sources sont alors injoignables ou ont change.
 */
export default class WebtoonsSyncCommand extends BaseCommand {
  static commandName = 'webtoons:sync'
  static description = 'Complete the catalogue from MangaUpdates, MangaDex and WEBTOON'
  static options: CommandOptions = { startApp: true }

  @flags.boolean({ description: 'Show what would change without writing anything' })
  declare dryRun: boolean

  @flags.boolean({ description: 'Do nothing if a sync ran in the last 15 hours' })
  declare ifDue: boolean

  async run() {
    if (this.ifDue && (await wasRecentlySynced())) {
      this.logger.log(SKIPPED_MARKER)
      return
    }
    const start = Date.now()
    // Le releve passe chaque nuit : il efface aussi les demandes d'inscription
    // restees sans reponse (30 jours).
    if (!this.dryRun) await purgeExpiredSignups()
    const report = await syncCatalogue({
      dryRun: this.dryRun,
      log: (line) => this.logger.log(line),
    })
    this.logger.log(SUMMARY_MARKER)
    this.logger.log(syncSummary(report, Date.now() - start))
    const alert = await readingAlert(report.changes)
    if (alert) {
      this.logger.log(READING_MARKER)
      this.logger.log(alert)
    }
    if (report.failed > 0 && report.checked === 0) this.exitCode = 1
  }
}
