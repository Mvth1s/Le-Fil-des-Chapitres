import type { HttpContext } from '@adonisjs/core/http'
import {
  approveChapterReports,
  dismissChapterReports,
  pendingChapterReports,
} from '#services/chapter_reports'
import { chapterReportsValidator } from '#validators/chapter_reports'

/** Chapitres lus au-dela des chapitres connus. Administrateur. */
export default class ChapterReportsController {
  async index({ response }: HttpContext) {
    return response.ok(await pendingChapterReports())
  }

  async approve({ request, response }: HttpContext) {
    const { reports } = await request.validateUsing(chapterReportsValidator)
    await approveChapterReports(reports)
    return response.noContent()
  }

  async dismiss({ request, response }: HttpContext) {
    const { reports } = await request.validateUsing(chapterReportsValidator)
    await dismissChapterReports(reports)
    return response.noContent()
  }
}
