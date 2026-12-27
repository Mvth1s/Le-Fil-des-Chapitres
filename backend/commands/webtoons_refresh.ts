import { BaseCommand, flags } from '@adonisjs/core/ace'
import type { CommandOptions } from '@adonisjs/core/types/ace'
import { refreshCatalogue } from '#services/catalogue_refresh'

/**
 * node ace webtoons:refresh [--dry-run]
 *
 * Remplace couvertures, resumes, auteurs et artistes par ceux des sources
 * (regles : services/catalogue_refresh.ts). A lancer d'abord avec --dry-run.
 */
export default class WebtoonsRefreshCommand extends BaseCommand {
  static commandName = 'webtoons:refresh'
  static description = 'Replace covers, summaries and credits with those of the sources'
  static options: CommandOptions = { startApp: true }

  @flags.boolean({ description: 'Show what would change without writing anything' })
  declare dryRun: boolean

  async run() {
    const report = await refreshCatalogue({
      dryRun: this.dryRun,
      log: (line) => this.logger.log(line),
    })
    this.logger.log('=== BILAN ===')
    this.logger.log(
      [
        `Lues ${report.checked}, ${this.dryRun ? 'à modifier' : 'modifiées'} ${report.changed}, résumés à relire ${report.toReview}`,
        `**Erreurs (${report.failed})**`,
      ].join('\n')
    )
    if (report.failed > 0 && report.checked === 0) this.exitCode = 1
  }
}
