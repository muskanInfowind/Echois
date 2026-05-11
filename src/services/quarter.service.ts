import { supabase } from '@/lib/supabase'

export type QuarterName = {
  year: number
  quarter: 1 | 2 | 3 | 4
  name: string
}

export const quarterService = {
  /**
   * Returns all named quarters for a journal as a lookup map.
   * Key format: `${year}-Q${quarter}`
   */
  async fetchNames(journalId: string): Promise<Map<string, string>> {
    const { data, error } = await supabase
      .from('quarters')
      .select('year, quarter, name')
      .eq('journal_id', journalId)
      .not('name', 'is', null)

    if (error) throw error

    const map = new Map<string, string>()
    for (const row of (data ?? []) as QuarterName[]) {
      if (row.name) map.set(`${row.year}-Q${row.quarter}`, row.name)
    }
    return map
  },

  /**
   * Upserts a custom name for a quarter. Pass null to clear the name.
   */
  async setName(
    journalId: string,
    year: number,
    quarter: 1 | 2 | 3 | 4,
    name: string | null
  ): Promise<void> {
    const { error } = await supabase
      .from('quarters')
      .upsert(
        { journal_id: journalId, year, quarter, name },
        { onConflict: 'journal_id,year,quarter' }
      )
    if (error) throw error
  },
}
