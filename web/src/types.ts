export interface StatLine { name: string; iv: number; ev: number; value: number; trained: boolean }
export interface Section { title: string; rows: [string, string][] }
/** Read from the kept bytes, so it can always be made again. It is left out of backups and sync. */
export interface Detail { ivName: string; ivMax: number; evName?: string; evMax: number; stats: StatLine[]; up: number; down: number; types: string[]; item?: string; moves: { name: string; type: string; pp: number }[]; handler?: string; sections: Section[] }
export interface Mon { key: string; species: number; form: number; gender: number; name: string; formName?: string; nickname?: string; level: number; game: string; gameId: number; gen: number; trainer: string; trainerId: string; mine: boolean; met?: string; place?: string; /** Set when `place` is not a spot in the game. */ origin?: string; metLevel: number; ball?: string; nature?: string; ability?: string; language?: string; mark?: string; egg: boolean; where: string; raw: string; context: string; detail?: Detail }
export interface Scan { id: string; game: string; gameId: number; gen: number; trainer: string; trainerId: string; play: string; playMinutes: number; started?: string; facts?: [string, string][]; shinies: Mon[] }
/** One shiny in the collection. `mon` is read from the save; everything else is this app's or yours. */
export interface Entry {
  key: string; mon: Mon; core?: string; save?: string; where?: string; left?: boolean; sample?: boolean; deleted?: boolean; added: string; updated: number;
  /** In-game play time, in minutes: at the scan that found it, and at the scan before that. */
  play?: number; playBefore?: number;
  encounters?: number; hunt?: string; huntFrom?: string; note?: string;
}
/** A registered save. `manual` ones were typed in, and are replaced when the real save is opened. */
export interface Save { id: string; game: string; gameId?: number; trainer: string; trainerId: string; play: number; started?: string; scanned: string; count: number; facts?: [string, string][]; label?: string; note?: string; manual?: boolean; sample?: boolean; deleted?: boolean; updated: number }
/** `entry` is the shiny that ended the hunt. */
export interface Hunt { id: string; species: number; save?: string; count: number; started: string; ended?: string; entry?: string; note?: string; deleted?: boolean; updated: number }
export interface Data { entries: Entry[]; saves: Save[]; hunts: Hunt[] }
export interface Game { name: string; ids: number[]; gen: number; shiny: string }
export interface Catalogue { core: string; reader: string; family: number[]; natures: string[]; balls: string[]; names: string[]; games: Game[]; forms: Record<string, string[]> }
export interface Region { name: string; games: string[]; w: number; h: number; land: string[]; places: Record<string, number[]>; /** Places whose squares are a whole area, not a spot. */ rough?: string[]; /** Why a place has no spot. */ off?: Record<string, string>; note?: string; hand?: 'all' | 'spots' | 'areas' }
export interface Spot { region: Region; cells: number[]; rough?: boolean; off?: string }
export interface View { shadows: boolean; game: string; trainer: string; save: string; sort: 'dex' | 'caught' | 'added' }
